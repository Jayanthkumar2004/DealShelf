import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getLocalList, setLocalList } from '../lib/utils';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const WISHLIST_STORAGE_KEY = 'ds_guest_wishlist';
const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [wishlistIds, setWishlistIds] = useState(() => getLocalList(WISHLIST_STORAGE_KEY));
  const [loading, setLoading] = useState(false);

  // Sync & merge guest wishlist into Supabase on sign in
  useEffect(() => {
    let active = true;
    async function syncWishlist() {
      if (!user || !isSupabaseConfigured || !supabase) {
        setWishlistIds(getLocalList(WISHLIST_STORAGE_KEY));
        return;
      }

      setLoading(true);
      try {
        const guestIds = getLocalList(WISHLIST_STORAGE_KEY);
        if (guestIds.length > 0) {
          const rows = guestIds.map((product_id) => ({ user_id: user.id, product_id }));
          await supabase.from('wishlist').upsert(rows, { onConflict: 'user_id,product_id', ignoreDuplicates: true });
          setLocalList(WISHLIST_STORAGE_KEY, []);
        }

        const { data, error } = await supabase
          .from('wishlist')
          .select('product_id')
          .eq('user_id', user.id);

        if (!error && active) {
          setWishlistIds((data || []).map((row) => row.product_id));
        }
      } catch {
        // non-blocking
      } finally {
        if (active) setLoading(false);
      }
    }

    syncWishlist();
    return () => {
      active = false;
    };
  }, [user]);

  const isWishlisted = useCallback((productId) => wishlistIds.includes(productId), [wishlistIds]);

  const toggleWishlist = useCallback(
    async (productId) => {
      if (!productId) return;
      const alreadySaved = wishlistIds.includes(productId);

      // Optimistic update
      const next = alreadySaved ? wishlistIds.filter((id) => id !== productId) : [productId, ...wishlistIds];
      setWishlistIds(next);

      if (!user || !isSupabaseConfigured || !supabase) {
        setLocalList(WISHLIST_STORAGE_KEY, next);
        showToast(alreadySaved ? 'Removed from wishlist' : 'Saved to wishlist', 'info', 2200);
        return;
      }

      try {
        if (alreadySaved) {
          const { error } = await supabase
            .from('wishlist')
            .delete()
            .eq('user_id', user.id)
            .eq('product_id', productId);
          if (error) throw error;
          showToast('Removed from wishlist', 'info', 2200);
        } else {
          const { error } = await supabase
            .from('wishlist')
            .insert({ user_id: user.id, product_id: productId });
          if (error) throw error;
          showToast('Saved to wishlist', 'success', 2200);
        }
      } catch (err) {
        // Rollback
        setWishlistIds(wishlistIds);
        showToast(err.message || 'Could not update wishlist', 'error');
      }
    },
    [wishlistIds, user, showToast]
  );

  return (
    <WishlistContext.Provider
      value={{
        wishlistIds,
        wishlistCount: wishlistIds.length,
        isWishlisted,
        toggleWishlist,
        loading,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
}
