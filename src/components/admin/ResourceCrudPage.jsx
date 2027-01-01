import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Upload } from 'lucide-react';
import { supabase, uploadImageAsset } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { logAdminActivity } from '../../lib/activityLog';
import { slugify } from '../../lib/utils';
import Modal from '../common/Modal';

export default function ResourceCrudPage({
  title,
  subtitle,
  table,
  entityType,
  orderBy = 'created_at',
  orderAsc = false,
  select = '*',
  fields,
  columns,
  defaultValues = {},
  searchKey = 'name',
  transformPayload,
}) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [rows, setRows] = useState([]);
  const [lookups, setLookups] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(defaultValues);
  const [uploadingField, setUploadingField] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase.from(table).select(select).order(orderBy, { ascending: orderAsc });
    if (search.trim() && searchKey) {
      q = q.ilike(searchKey, `%${search.trim().replace(/[%_,]/g, '')}%`);
    }
    const { data, error } = await q;
    if (error) showToast(error.message, 'error');
    setRows(data || []);
    setLoading(false);
  }, [table, select, orderBy, orderAsc, search, searchKey, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    fields.forEach(async (f) => {
      if (f.type === 'lookup' && f.lookupTable) {
        const { data } = await supabase.from(f.lookupTable).select('id, name').order('name');
        setLookups((prev) => ({ ...prev, [f.name]: data || [] }));
      }
    });
  }, [fields]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...defaultValues });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditingId(row.id);
    const next = {};
    fields.forEach((f) => {
      if (f.type === 'datetime' && row[f.name]) {
        next[f.name] = String(row[f.name]).slice(0, 16);
      } else {
        next[f.name] = row[f.name] ?? defaultValues[f.name] ?? (f.type === 'checkbox' ? false : '');
      }
    });
    setForm(next);
    setModalOpen(true);
  };

  const handleUpload = async (field, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field.name);
    try {
      const url = await uploadImageAsset(field.bucket || 'site-assets', file, field.name, Boolean(field.allowSvg));
      setForm((prev) => ({ ...prev, [field.name]: url }));
      showToast('File uploaded.', 'success', 2000);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploadingField('');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      let payload = { ...form };
      fields.forEach((f) => {
        if (f.type === 'number' && payload[f.name] !== '') payload[f.name] = Number(payload[f.name]);
        if (f.type === 'number' && payload[f.name] === '') payload[f.name] = null;
        if (f.type === 'datetime') payload[f.name] = payload[f.name] ? new Date(payload[f.name]).toISOString() : null;
        if (f.type === 'lookup' && !payload[f.name]) payload[f.name] = null;
        if (f.autoSlugFrom && !payload[f.name]) payload[f.name] = slugify(payload[f.autoSlugFrom]);
        if (typeof payload[f.name] === 'string' && f.type !== 'textarea') payload[f.name] = payload[f.name].trim();
      });
      if (transformPayload) payload = transformPayload(payload, editingId);

      if (editingId) {
        const { error } = await supabase.from(table).update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from(table).insert(payload);
        if (error) throw error;
      }

      await logAdminActivity({
        adminId: user?.id,
        action: editingId ? `${entityType}.updated` : `${entityType}.created`,
        entityType,
        entityLabel: payload.name || payload.title || payload.code || entityType,
      });
      showToast(`${title} saved.`, 'success');
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err.message || 'Save failed.', 'error');
    }
  };

  const handleDelete = async (row) => {
    const label = row.name || row.title || row.code || 'this item';
    if (!window.confirm(`Delete "${label}"?`)) return;
    const { error } = await supabase.from(table).delete().eq('id', row.id);
    if (error) return showToast(error.message, 'error');
    await logAdminActivity({ adminId: user?.id, action: `${entityType}.deleted`, entityType, entityId: row.id, entityLabel: label });
    showToast('Deleted.', 'success');
    load();
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Plus size={15} /> Add New
        </button>
      </div>

      <div className="admin-card">
        {searchKey && (
          <div className="admin-toolbar">
            <input
              type="search"
              className="input"
              placeholder={`Search ${title.toLowerCase()}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ maxWidth: 280 }}
            />
          </div>
        )}
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                {columns.map((c) => <th key={c.key}>{c.label}</th>)}
                <th style={{ width: 96 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={columns.length + 1} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={columns.length + 1} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No records found.</td></tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id}>
                    {columns.map((c) => (
                      <td key={c.key}>{c.render ? c.render(row) : (row[c.key] ?? '—')}</td>
                    ))}
                    <td>
                      <div className="table-actions">
                        <button type="button" className="btn-icon" onClick={() => openEdit(row)}><Pencil size={14} /></button>
                        <button type="button" className="btn-icon" onClick={() => handleDelete(row)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        title={editingId ? `Edit ${entityType}` : `Add ${entityType}`}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" form="crud-form" className="btn btn-primary btn-sm">Save</button>
          </>
        }
      >
        <form id="crud-form" onSubmit={handleSave} className="form-grid">
          {fields.map((f) => {
            if (f.type === 'checkbox') {
              return (
                <label key={f.name} className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={Boolean(form[f.name])}
                    onChange={(e) => setForm({ ...form, [f.name]: e.target.checked })}
                  />
                  <span>{f.label}</span>
                </label>
              );
            }
            if (f.type === 'textarea') {
              return (
                <div key={f.name} className="field">
                  <label>{f.label}{f.required ? ' *' : ''}</label>
                  <textarea
                    className="textarea"
                    required={f.required}
                    value={form[f.name] ?? ''}
                    onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                  />
                </div>
              );
            }
            if (f.type === 'select') {
              return (
                <div key={f.name} className="field">
                  <label>{f.label}</label>
                  <select className="select" value={form[f.name] ?? ''} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}>
                    {f.options.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </select>
                </div>
              );
            }
            if (f.type === 'lookup') {
              return (
                <div key={f.name} className="field">
                  <label>{f.label}</label>
                  <select className="select" value={form[f.name] ?? ''} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}>
                    <option value="">None</option>
                    {(lookups[f.name] || []).map((opt) => <option key={opt.id} value={opt.id}>{opt.name}</option>)}
                  </select>
                </div>
              );
            }
            if (f.type === 'image') {
              return (
                <div key={f.name} className="field">
                  <label>{f.label}{f.required ? ' *' : ''}</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input"
                      required={f.required}
                      placeholder="https://..."
                      value={form[f.name] ?? ''}
                      onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                    />
                    <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> {uploadingField === f.name ? '...' : 'Upload'}
                      <input type="file" accept="image/*" hidden onChange={(e) => handleUpload(f, e)} />
                    </label>
                  </div>
                </div>
              );
            }
            return (
              <div key={f.name} className="field">
                <label>{f.label}{f.required ? ' *' : ''}</label>
                <input
                  className="input"
                  type={f.type === 'datetime' ? 'datetime-local' : f.type || 'text'}
                  required={f.required}
                  placeholder={f.placeholder}
                  value={form[f.name] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => {
                      const next = { ...prev, [f.name]: val };
                      if (!editingId) {
                        const slugField = fields.find((x) => x.autoSlugFrom === f.name);
                        if (slugField) next[slugField.name] = slugify(val);
                      }
                      return next;
                    });
                  }}
                />
              </div>
            );
          })}
        </form>
      </Modal>
    </div>
  );
}
