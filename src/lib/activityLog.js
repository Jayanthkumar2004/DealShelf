import { supabase, isSupabaseConfigured } from './supabase';

/**
 * Records an admin action in `admin_activity_logs`.
 * Failures never break the primary CRUD action.
 */
export async function logAdminActivity({ adminId, action, entityType, entityId = null, entityLabel = null, metadata = {} }) {
  if (!isSupabaseConfigured || !supabase || !adminId) return;
  try {
    await supabase.from('admin_activity_logs').insert({
      admin_id: adminId,
      action,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      entity_label: entityLabel ? String(entityLabel).slice(0, 180) : null,
      metadata,
    });
  } catch {
    // Never fail main workflow over audit log error
  }
}
