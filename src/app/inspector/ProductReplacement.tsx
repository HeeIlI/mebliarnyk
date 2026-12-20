import { useState, type FormEvent } from 'react';
import type { Furniture } from '@/domain';
import type { CatalogProduct, snapshot as makeSnapshot } from '@/catalog';
import { commandMessages, setFurnitureProduct } from '@/state';
import { Button, Select } from '@/ui';

export function ProductReplacement({ item, close }: { item: Furniture; close?: () => void }) {
  const [products, setProducts] = useState<{
    options: CatalogProduct[];
    snapshot: typeof makeSnapshot;
  }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  async function find() {
    setLoading(true);
    setError(undefined);
    try {
      const { loadCatalog, loadCatalogIndex, snapshot } = await import('@/catalog');
      const { items } = await loadCatalog();
      const options = [...items, ...loadCatalogIndex().items].filter(
        (p) =>
          p.categoryId === item.categoryId &&
          p.id !== item.product?.productId &&
          p.widthMm !== undefined &&
          p.depthMm !== undefined &&
          p.heightMm !== undefined,
      );
      if (options.length) setProducts({ options, snapshot });
      else setError('У каталозі немає іншого товару цієї категорії з відомими габаритами.');
    } catch {
      setError('Не вдалося завантажити каталог.');
    } finally {
      setLoading(false);
    }
  }
  function replace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = new FormData(event.currentTarget).get('product');
    if (!products) return;
    const product = products.options.find((p) => p.id === id);
    if (!product) return;
    const result = setFurnitureProduct(
      item.id,
      {
        categoryId: product.categoryId,
        materials: product.materials,
        modelId: product.modelId,
        params: product.params,
        name: product.name,
        product: { ...products.snapshot(product), quantity: item.product?.quantity ?? 1 },
        widthMm: product.widthMm,
        depthMm: product.depthMm,
        heightMm: product.heightMm,
      },
      new FormData(event.currentTarget).has('keep') ? 'keep-current' : 'take-product',
    );
    if (!result.ok) return setError(commandMessages[result.reason]);
    setProducts(undefined);
    setError(undefined);
    close?.();
  }
  return (
    <>
      {!products ? (
        <Button disabled={loading || item.locked} onClick={() => void find()}>
          {loading ? 'Пошук товарів…' : 'Замінити товар'}
        </Button>
      ) : (
        <form className="editor-form" onSubmit={replace}>
          <label>
            Товар
            <Select label="Товар" name="product">
              {products.options.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="pair">
            Залишити габарити
            <input type="checkbox" name="keep" />
          </label>
          <Button className="primary" type="submit" disabled={item.locked}>
            Замінити
          </Button>
          <Button
            onClick={() => {
              setProducts(undefined);
              setError(undefined);
            }}
          >
            Скасувати заміну
          </Button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
