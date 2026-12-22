import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { MENU_CATEGORY_NAMES } from '@/lib/constants';
import { VegDot } from '@/components/ui/Shared';
import type { MenuCategory, MenuItem, Restaurant } from '@/lib/types';
import { cn } from '@/lib/cn';

const inputCls = 'w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-forest';

export function MenuManager({ restaurant }: { restaurant: Restaurant }) {
  const [cats, setCats] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCat, setNewCat] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const { data: c } = await supabase
      .from('menu_categories').select('*').eq('restaurant_id', restaurant.id).order('position');
    const { data: i } = await supabase
      .from('menu_items').select('*').eq('restaurant_id', restaurant.id).order('name');
    setCats((c as MenuCategory[]) ?? []);
    setItems((i as MenuItem[]) ?? []);
    setLoading(false);
  }, [restaurant.id]);

  useEffect(() => { void load(); }, [load]);

  async function addCategory(name: string) {
    if (!name.trim()) return;
    await supabase.from('menu_categories').insert({
      restaurant_id: restaurant.id, name: name.trim(), position: cats.length,
    });
    setNewCat('');
    void load();
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-card">
      <h2 className="font-bold">Menu Manager</h2>
      <p className="text-xs text-stone-400">Diners see this menu read-only — prices and availability update in real time.</p>

      {loading && <Loader2 className="mt-4 animate-spin text-stone-400" size={20} />}

      {!loading && (
        <>
          <div className="mt-3 flex gap-2">
            <select value="" onChange={(e) => void addCategory(e.target.value)} className={cn(inputCls, 'flex-1')}>
              <option value="">Add a category…</option>
              {MENU_CATEGORY_NAMES.filter((n) => !cats.some((c) => c.name === n)).map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <input
              value={newCat} onChange={(e) => setNewCat(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void addCategory(newCat)}
              placeholder="Or custom…" className={cn(inputCls, 'w-32')}
            />
            <button
              onClick={() => void addCategory(newCat)}
              className="rounded-xl bg-forest px-3 text-white hover:bg-forest-dark"
              title="Add category"
            >
              <Plus size={16} />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {cats.map((c) => (
              <div key={c.id} className="rounded-xl border border-stone-200">
                <div className="flex items-center justify-between border-b border-stone-100 px-3 py-2">
                  <p className="text-sm font-bold">{c.name}</p>
                  <button
                    title="Delete category"
                    onClick={async () => {
                      await supabase.from('menu_categories').delete().eq('id', c.id);
                      void load();
                    }}
                    className="text-stone-300 hover:text-red-500"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="divide-y divide-stone-50">
                  {items.filter((i) => i.category_id === c.id).map((i) => (
                    <MenuItemRow key={i.id} item={i} onChanged={load} />
                  ))}
                  {items.filter((i) => i.category_id === c.id).length === 0 && (
                    <p className="px-3 py-2 text-xs text-stone-400">No dishes yet.</p>
                  )}
                </div>
                <AddItemForm categoryId={c.id} restaurantId={restaurant.id} onAdded={load} />
              </div>
            ))}
            {cats.length === 0 && (
              <p className="rounded-xl border border-dashed border-stone-300 p-4 text-sm text-stone-500">
                Add a category first, then add dishes to it.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function MenuItemRow({ item, onChanged }: { item: MenuItem; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [price, setPrice] = useState(String(Number(item.price)));
  const [description, setDescription] = useState(item.description ?? '');

  async function save() {
    await supabase.from('menu_items').update({
      name, price: Number(price), description: description || null,
    }).eq('id', item.id);
    setEditing(false);
    onChanged();
  }

  return (
    <div className="px-3 py-2.5">
      {editing ? (
        <div className="space-y-2">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Dish name" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} placeholder="Description" />
          <div className="flex gap-2">
            <input value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} className={cn(inputCls, 'w-24')} placeholder="₹" />
            <button onClick={() => void save()} className="rounded-lg bg-forest px-3 text-xs font-bold text-white">Save</button>
            <button onClick={() => setEditing(false)} className="rounded-lg border border-stone-300 px-3 text-xs font-semibold">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2.5">
          <VegDot isVeg={item.is_veg} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{item.name}</p>
            <p className="text-xs text-stone-500">₹{Number(item.price).toLocaleString('en-IN')}</p>
          </div>
          <button
            onClick={async () => {
              await supabase.from('menu_items').update({ available: !item.available }).eq('id', item.id);
              onChanged();
            }}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-bold',
              item.available ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'
            )}
          >
            {item.available ? 'In Stock' : 'Unavailable'}
          </button>
          <button
            onClick={async () => {
              await supabase.from('menu_items').update({ is_veg: !item.is_veg }).eq('id', item.id);
              onChanged();
            }}
            title="Toggle veg / non-veg"
            className="text-xs text-stone-400 hover:text-forest"
          >
            {item.is_veg ? 'Veg' : 'NonVeg'}
          </button>
          <button onClick={() => setEditing(true)} className="text-xs font-semibold text-forest hover:underline">Edit</button>
          <button
            onClick={async () => {
              await supabase.from('menu_items').delete().eq('id', item.id);
              onChanged();
            }}
            className="text-stone-300 hover:text-red-500"
            title="Delete dish"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

function AddItemForm({ categoryId, restaurantId, onAdded }: {
  categoryId: string; restaurantId: string; onAdded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [isVeg, setIsVeg] = useState(true);
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!name.trim() || !price) return;
    setBusy(true);
    await supabase.from('menu_items').insert({
      restaurant_id: restaurantId, category_id: categoryId,
      name: name.trim(), price: Number(price), is_veg: isVeg,
    });
    setBusy(false); setName(''); setPrice('');
    onAdded();
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-forest hover:bg-forest-50"
      >
        <Plus size={13} /> Add dish
      </button>
    );
  }

  return (
    <div className="space-y-2 border-t border-stone-100 bg-cream/60 p-3">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Dish name" className={inputCls} />
      <div className="flex gap-2">
        <input value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} placeholder="₹ price" className={cn(inputCls, 'w-24')} />
        <button
          onClick={() => setIsVeg((v) => !v)}
          className="rounded-xl border border-stone-300 px-3 text-xs font-semibold"
        >
          {isVeg ? 'Veg' : 'NonVeg'}
        </button>
        <button onClick={() => void add()} disabled={busy} className="flex-1 rounded-xl bg-forest text-xs font-bold text-white hover:bg-forest-dark disabled:opacity-60">
          Add
        </button>
        <button onClick={() => setOpen(false)} className="rounded-xl border border-stone-300 px-3 text-xs font-semibold">✕</button>
      </div>
    </div>
  );
}
