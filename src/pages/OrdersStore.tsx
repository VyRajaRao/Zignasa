import { Layout } from '@/components/layout/Layout';
import { useState } from 'react';
import { useStore } from '@/store/useStore';
import fulfillment, { OrderRequest } from '@/services/fulfillment';
import drugs from '@/services/drugs';
import { Button } from '@/components/ui/button';

type CatalogItem = { id: string; name: string; rxcui?: string };

const OrdersStore = () => {
  const { elderlyMode, user } = useStore();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [orderResult, setOrderResult] = useState<any>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CatalogItem[]>([]);
  const [searching, setSearching] = useState(false);

  async function search(name: string) {
    setQuery(name);
    if (!name || name.trim().length < 2) {
      setResults([]);
      return;
    }

    try {
      setSearching(true);
      const res = await fetch('/api/store/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: name.trim() }) });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || 'Search failed');
      }
      const data = await res.json();
      // If server returned RxNav structure, map to results
      if (data.source === 'rxnav' && data.data) {
        const items: CatalogItem[] = [];
        try {
          const drugGroup = data.data.drugGroup;
          if (drugGroup && drugGroup.conceptGroup) {
            for (const group of drugGroup.conceptGroup) {
              const concepts = group.concept || [];
              for (const c of concepts) {
                items.push({ id: `${c.rxcui || 'rx'}-${items.length}`, name: c.name, rxcui: c.rxcui });
              }
            }
          }
        } catch (e) {
          // ignore
        }
        setResults(items);
      } else if (Array.isArray(data)) {
        // server returned list
        setResults(data as any);
      } else {
        setResults([]);
      }
    } catch (err: any) {
      setResults([]);
      console.error('Store search failed', err);
      setOrderResult({ error: err.message || String(err) });
    } finally {
      setSearching(false);
    }
  }

  function addToCart(item: CatalogItem) {
    setCart((c) => ({ ...c, [item.id]: (c[item.id] || 0) + 1 }));
  }

  function removeFromCart(id: string) {
    setCart((c) => {
      const copy = { ...c };
      delete copy[id];
      return copy;
    });
  }

  async function checkout() {
    if (!user) return; // require login
    const items = Object.entries(cart).map(([id, qty]) => {
      const found = results.find(r => `${r.id}` === id) || { name: id };
      return { sku: undefined, name: found.name, quantity: qty };
    });

    const payload: OrderRequest = {
      patientId: user.id,
      items,
      shippingAddress: user.address || undefined,
    };

    try {
      setLoading(true);
      const res = await fulfillment.createOrder(payload);
      setOrderResult(res);
      setCart({});
    } catch (err: any) {
      setOrderResult({ error: err.message || String(err) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className={elderlyMode ? 'text-3xl font-bold' : 'text-2xl font-bold'}>Orders & Store</h1>
            <p className="text-muted-foreground">Search medications (RxNorm) and place orders via our fulfillment partners.</p>
            <p className="text-sm text-muted-foreground mt-1">Data sources: <a className="underline" href="https://rxnav.nlm.nih.gov/" target="_blank" rel="noreferrer">RxNorm / RxNav</a>. Fulfillment via Truepill/FuzeRx proxies.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card p-4 glass">
            <h3 className="font-semibold mb-2">Search Medications</h3>
            <div className="mb-2">
              <input placeholder="Search medication by name" value={query} onChange={(e) => setQuery(e.target.value)} className="w-full p-2 rounded border" />
            </div>
            <div className="mb-2 flex gap-2">
              <Button size="sm" onClick={() => search(query)} disabled={searching}>{searching ? 'Searching...' : 'Search'}</Button>
              <Button size="sm" variant="outline" onClick={() => { setQuery(''); setResults([]); }}>Clear</Button>
            </div>

            <div className="space-y-2 max-h-64 overflow-auto">
              {results.length === 0 ? (
                <div className="text-muted-foreground">No results</div>
              ) : (
                results.map((r) => (
                  <div key={r.id} className="flex items-center justify-between">
                    <div>
                      <div className="font-medium">{r.name}</div>
                      <div className="text-sm text-muted-foreground">RxCUI: {r.rxcui || 'N/A'}</div>
                    </div>
                    <div>
                      <Button size="sm" onClick={() => addToCart(r)}>Add</Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card p-4 glass">
            <h3 className="font-semibold mb-2">Cart</h3>
            {Object.keys(cart).length === 0 ? (
              <div className="text-muted-foreground">Cart is empty</div>
            ) : (
              <div className="space-y-2">
                {Object.entries(cart).map(([id, qty]) => {
                  const p = results.find((s) => s.id === id) || { name: id } as any;
                  return (
                    <div key={id} className="flex items-center justify-between">
                      <div>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-sm text-muted-foreground">Quantity: {qty}</div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="destructive" onClick={() => removeFromCart(id)}>Remove</Button>
                      </div>
                    </div>
                  );
                })}
                <div className="pt-2">
                  <Button className="gradient-primary" onClick={checkout} disabled={loading}>{loading ? 'Placing order...' : 'Checkout'}</Button>
                </div>
              </div>
            )}
          </div>

          <div className="card p-4 glass">
            <h3 className="font-semibold mb-2">Order Status</h3>
            {orderResult ? (
              <pre className="text-sm overflow-auto max-h-40">{JSON.stringify(orderResult, null, 2)}</pre>
            ) : (
              <div className="text-muted-foreground">No recent orders</div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default OrdersStore;
