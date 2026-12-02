"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ProductMedia } from "@/components/shop/ProductMedia";
import { readProductImage } from "@/components/shop/readProductImage";
import { formatGhs } from "@/lib/money";
import { LOW_STOCK_AT, stockLevel, type StockLevel } from "@/modules/shop/domain/catalogue";

export type CatalogueProduct = {
  id: string;
  name: string;
  description: string;
  priceMinor: number;
  colorHex: string;
  imageUrl: string | null;
  stock: number;
  active: boolean;
};

type FilterId = "all" | "listed" | "unlisted" | "low" | "out";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "All products" },
  { id: "listed", label: "Listed" },
  { id: "unlisted", label: "Unlisted" },
  { id: "low", label: "Low stock" },
  { id: "out", label: "Out of stock" },
];

const STOCK_LABEL: Record<StockLevel, string> = {
  ok: "In stock",
  low: "Low stock",
  out: "Out of stock",
};

function minorToInput(minor: number): string {
  const major = Math.floor(Math.abs(minor) / 100);
  const cents = Math.abs(minor) % 100;
  return cents === 0 ? String(major) : `${major}.${cents.toString().padStart(2, "0")}`;
}

function parseStock(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const stock = Number(value);
  if (!Number.isInteger(stock) || stock > 100_000) return null;
  return stock;
}

function parsePrice(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  if (!(amount > 0) || amount > 50_000) return null;
  return amount;
}

function matchesFilter(product: CatalogueProduct, filter: FilterId): boolean {
  const level = stockLevel(product.stock);
  if (filter === "listed") return product.active;
  if (filter === "unlisted") return !product.active;
  if (filter === "low") return level === "low";
  if (filter === "out") return level === "out";
  return true;
}

function matchesQuery(product: CatalogueProduct, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    product.name.toLowerCase().includes(needle) || product.description.toLowerCase().includes(needle)
  );
}

async function sendProduct(
  method: "POST" | "PATCH" | "DELETE",
  body: Record<string, unknown>,
): Promise<{ ok: true; data: CatalogueProduct & { removed?: "delete" | "archive" } } | { ok: false; error: string }> {
  const res = await fetch("/api/shop/merchant/products", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await res.json()) as {
    error?: string;
    data?: CatalogueProduct & { removed?: "delete" | "archive" };
  };
  if (!res.ok || !payload.data) return { ok: false, error: payload.error ?? "Something went wrong" };
  return { ok: true, data: payload.data };
}

export function ProductCatalogue({ products }: { products: CatalogueProduct[] }) {
  const router = useRouter();
  const searchId = useId();
  const [rows, setRows] = useState(products);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  const [stockDraft, setStockDraft] = useState<Record<string, string>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [editing, setEditing] = useState<CatalogueProduct | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<CatalogueProduct | null>(null);

  const removedIds = useRef(new Set<string>());
  const overrides = useRef(new Map<string, CatalogueProduct>());
  const pendingAdds = useRef<CatalogueProduct[]>([]);

  function mergeCatalogue(server: CatalogueProduct[]) {
    const ids = new Set(server.map((product) => product.id));
    const merged = server
      .filter((product) => !removedIds.current.has(product.id))
      .map((product) => {
        const override = overrides.current.get(product.id);
        if (!override) return product;
        const next = { ...product, ...override, imageUrl: override.imageUrl ?? product.imageUrl };
        if (
          next.name === product.name &&
          next.description === product.description &&
          next.priceMinor === product.priceMinor &&
          next.stock === product.stock &&
          next.active === product.active &&
          next.colorHex === product.colorHex &&
          (next.imageUrl ?? "") === (product.imageUrl ?? "")
        ) {
          overrides.current.delete(product.id);
          return product;
        }
        return next;
      });
    for (const added of pendingAdds.current) {
      if (!ids.has(added.id) && !removedIds.current.has(added.id)) merged.push(added);
    }
    pendingAdds.current = pendingAdds.current.filter((added) => !ids.has(added.id));
    return merged.sort((a, b) => a.name.localeCompare(b.name));
  }

  useEffect(() => {
    setRows(mergeCatalogue(products));
  }, [products]);

  const listed = rows.filter((product) => product.active).length;
  const lowStock = rows.filter((product) => stockLevel(product.stock) === "low").length;
  const visible = rows.filter((product) => matchesFilter(product, filter) && matchesQuery(product, query));

  function count(id: FilterId): number {
    return rows.filter((product) => matchesFilter(product, id)).length;
  }

  function applySaved(next: CatalogueProduct) {
    const saved = { ...next, imageUrl: next.imageUrl ?? null };
    overrides.current.set(saved.id, saved);
    setRows((current) =>
      current
        .map((product) => (product.id === saved.id ? { ...product, ...saved, imageUrl: saved.imageUrl ?? product.imageUrl } : product))
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
    setStockDraft((current) => {
      if (!(next.id in current)) return current;
      const copy = { ...current };
      delete copy[next.id];
      return copy;
    });
    router.refresh();
  }

  async function saveStock(product: CatalogueProduct) {
    const stock = parseStock(stockDraft[product.id] ?? "");
    if (stock === null) {
      toast.error("Stock must be a whole number from 0 to 100,000");
      return;
    }
    setPendingId(product.id);
    try {
      const result = await sendProduct("PATCH", { id: product.id, stock });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Stock updated");
      applySaved({ ...product, ...result.data, imageUrl: product.imageUrl });
    } finally {
      setPendingId(null);
    }
  }

  async function toggleListed(product: CatalogueProduct) {
    setPendingId(product.id);
    try {
      const result = await sendProduct("PATCH", { id: product.id, active: !product.active });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.data.active ? "Product listed" : "Product unlisted");
      applySaved({ ...product, ...result.data, imageUrl: product.imageUrl });
    } finally {
      setPendingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    const product = deleting;
    setPendingId(product.id);
    try {
      const result = await sendProduct("DELETE", { id: product.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      removedIds.current.add(product.id);
      overrides.current.delete(product.id);
      setRows((current) => current.filter((row) => row.id !== product.id));
      setDeleting(null);
      toast.success(
        result.data.removed === "archive"
          ? "Removed from your catalogue. Past orders still show this product."
          : "Product deleted",
      );
      router.refresh();
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="cat">
      <div className="cat-head">
        <div>
          <h1 className="merchant-title">Products</h1>
          <p className="merchant-meta">Manage your catalogue, stock, and what shoppers can see.</p>
        </div>
        <button className="btn btn-primary" type="button" onClick={() => setCreating(true)}>
          Add product
        </button>
      </div>

      <div className="cat-stats">
        <div className="cat-stat">
          <span>Total products</span>
          <strong>{rows.length}</strong>
        </div>
        <div className="cat-stat">
          <span>Listed</span>
          <strong>{listed}</strong>
        </div>
        <div className="cat-stat">
          <span>Low stock</span>
          <strong>{lowStock}</strong>
        </div>
      </div>

      <div className="cat-toolbar">
        <label className="cat-search" htmlFor={searchId}>
          <span className="cat-sr">Search products</span>
          <input
            id={searchId}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products"
            autoComplete="off"
          />
        </label>
        <div className="merchant-filters" aria-label="Filter products">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              className="merchant-filter"
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
              <span className="merchant-filter-count">{count(item.id)}</span>
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="cat-empty">
          <p>{rows.length === 0 ? "No products yet." : "No products match this search or filter."}</p>
          {query || filter !== "all" ? (
            <button
              className="btn btn-secondary"
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : (
        <div className="cat-table-wrap">
          <table className="cat-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Visibility</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((product) => {
                const level = stockLevel(product.stock);
                const draft = stockDraft[product.id];
                const dirty = draft !== undefined && draft !== String(product.stock);
                const busy = pendingId === product.id;
                return (
                  <tr key={product.id}>
                    <td data-label="Product">
                      <div className="cat-product">
                        <ProductMedia
                          imageUrl={product.imageUrl}
                          colorHex={product.colorHex}
                          name=""
                          fit="contain"
                          className="cat-thumb"
                        />
                        <div className="cat-copy">
                          <p className="cat-name">{product.name}</p>
                          {product.description ? <p className="cat-desc">{product.description}</p> : null}
                        </div>
                      </div>
                    </td>
                    <td className="cat-price" data-label="Price">
                      {formatGhs(product.priceMinor)}
                    </td>
                    <td data-label="Stock">
                      <div className="cat-stock">
                        <input
                          className="cat-stock-input"
                          inputMode="numeric"
                          aria-label={`Stock for ${product.name}`}
                          value={draft ?? String(product.stock)}
                          disabled={busy}
                          onChange={(event) =>
                            setStockDraft((current) => ({ ...current, [product.id]: event.target.value }))
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter" && dirty) void saveStock(product);
                          }}
                        />
                        <span className={`cat-level cat-level-${level}`}>{STOCK_LABEL[level]}</span>
                        {dirty ? (
                          <button
                            className="cat-stock-save"
                            type="button"
                            disabled={busy}
                            onClick={() => void saveStock(product)}
                          >
                            {busy ? "Saving…" : "Save"}
                          </button>
                        ) : null}
                      </div>
                    </td>
                    <td data-label="Visibility">
                      <button
                        className={`cat-vis ${product.active ? "is-listed" : "is-unlisted"}`}
                        type="button"
                        aria-pressed={product.active}
                        disabled={busy}
                        onClick={() => void toggleListed(product)}
                      >
                        {product.active ? "Listed" : "Unlisted"}
                      </button>
                    </td>
                    <td data-label="Actions">
                      <div className="cat-actions">
                        <button className="cat-action" type="button" disabled={busy} onClick={() => setEditing(product)}>
                          Edit
                        </button>
                        <button
                          className="cat-action cat-action-danger"
                          type="button"
                          disabled={busy}
                          onClick={() => setDeleting(product)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="cat-note">Low stock means 1 to {LOW_STOCK_AT} left. Out of stock means none left.</p>

      {editing ? (
        <ProductDialog
          title="Edit product"
          product={editing}
          busy={pendingId === editing.id}
          onClose={() => setEditing(null)}
          onSave={async (body) => {
            setPendingId(editing.id);
            try {
              const result = await sendProduct("PATCH", body);
              if (!result.ok) {
                toast.error(result.error);
                return false;
              }
              toast.success("Product saved");
              applySaved({
                ...editing,
                ...result.data,
                imageUrl: typeof body.imageUrl === "string" ? body.imageUrl : editing.imageUrl,
              });
              setEditing(null);
              return true;
            } finally {
              setPendingId(null);
            }
          }}
        />
      ) : null}

      {creating ? (
        <ProductDialog
          title="Add product"
          product={null}
          busy={pendingId === "create"}
          onClose={() => setCreating(false)}
          onSave={async (body) => {
            setPendingId("create");
            try {
              const result = await sendProduct("POST", body);
              if (!result.ok) {
                toast.error(result.error);
                return false;
              }
              toast.success("Product added");
              const added = { ...result.data, imageUrl: result.data.imageUrl ?? null };
              pendingAdds.current = [...pendingAdds.current, added];
              setRows((current) =>
                [...current.filter((product) => product.id !== added.id), added].sort((a, b) =>
                  a.name.localeCompare(b.name),
                ),
              );
              setCreating(false);
              router.refresh();
              return true;
            } finally {
              setPendingId(null);
            }
          }}
        />
      ) : null}

      {deleting ? (
        <ConfirmDelete
          name={deleting.name}
          busy={pendingId === deleting.id}
          onCancel={() => {
            if (pendingId === deleting.id) return;
            setDeleting(null);
          }}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </div>
  );
}

function ProductDialog({
  title,
  product,
  busy,
  onClose,
  onSave,
}: {
  title: string;
  product: CatalogueProduct | null;
  busy: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [price, setPrice] = useState(product ? minorToInput(product.priceMinor) : "");
  const [stock, setStock] = useState(product ? String(product.stock) : "");
  const [colorHex, setColorHex] = useState(product?.colorHex ?? "#CBD5E1");
  const [active, setActive] = useState(product?.active ?? true);
  const [imageUrl, setImageUrl] = useState(product?.imageUrl ?? "");
  const [imageChanged, setImageChanged] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialogRef.current;
    if (node && !node.open) node.showModal();
    return () => {
      if (node?.open) node.close();
    };
  }, []);

  const dirty = product
    ? name !== product.name ||
      description !== product.description ||
      price !== minorToInput(product.priceMinor) ||
      stock !== String(product.stock) ||
      colorHex !== product.colorHex ||
      active !== product.active ||
      imageChanged
    : name !== "" || description !== "" || price !== "" || stock !== "" || imageChanged || colorHex !== "#CBD5E1";

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  function requestClose() {
    if (busy) return;
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    onClose();
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      setImageUrl(await readProductImage(file));
      setImageChanged(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read image");
    }
  }

  async function submit() {
    const nextStock = parseStock(stock);
    const priceGhs = parsePrice(price);
    if (name.trim().length < 2 || name.trim().length > 80) {
      toast.error("Name must be 2 to 80 characters");
      return;
    }
    if (description.trim().length < 3 || description.trim().length > 500) {
      toast.error("Description must be 3 to 500 characters");
      return;
    }
    if (priceGhs === null) {
      toast.error("Enter a price in cedis, up to two decimal places");
      return;
    }
    if (nextStock === null) {
      toast.error("Stock must be a whole number from 0 to 100,000");
      return;
    }
    if (!product && !imageUrl) {
      toast.error("Add a product image");
      return;
    }
    const body: Record<string, unknown> = product
      ? {
          id: product.id,
          name: name.trim(),
          description: description.trim(),
          priceGhs,
          colorHex,
          stock: nextStock,
          active,
          ...(imageChanged && imageUrl ? { imageUrl } : {}),
        }
      : {
          name: name.trim(),
          description: description.trim(),
          priceGhs,
          colorHex,
          stock: nextStock,
          imageUrl,
        };
    await onSave(body);
  }

  return (
    <dialog
      ref={dialogRef}
      className="cat-dialog"
      aria-labelledby="cat-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <form
        className="cat-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <h2 id="cat-dialog-title">{title}</h2>
        <label>
          <span className="label">Name</span>
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
        </label>
        <label>
          <span className="label">Description</span>
          <textarea
            className="input cat-textarea"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            required
          />
        </label>
        <div className="cat-form-grid">
          <label>
            <span className="label">Price (GHS)</span>
            <input className="input" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} required />
          </label>
          <label>
            <span className="label">Stock</span>
            <input className="input" inputMode="numeric" value={stock} onChange={(event) => setStock(event.target.value)} required />
          </label>
          <label>
            <span className="label">Fallback colour</span>
            <input className="input cat-color" type="color" value={colorHex} onChange={(event) => setColorHex(event.target.value)} />
          </label>
        </div>
        <label>
          <span className="label">{product ? "Replace image" : "Product image"}</span>
          <input className="input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void onFile(event.target.files?.[0])} />
        </label>
        {imageUrl ? (
          <ProductMedia imageUrl={imageUrl} colorHex={colorHex} name={name || "Product preview"} fit="contain" className="cat-preview" />
        ) : (
          <p className="cat-hint">
            {product ? "The current image stays if you don’t choose a new one." : "JPEG, PNG, or WebP. Shown on the storefront."}
          </p>
        )}
        {product ? (
          <label className="cat-listed">
            <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
            Listed on the storefront
          </label>
        ) : null}
        <div className="cat-form-actions">
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={requestClose}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "Saving…" : product ? "Save changes" : "Create product"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function ConfirmDelete({
  name,
  busy,
  onCancel,
  onConfirm,
}: {
  name: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialogRef.current;
    if (node && !node.open) node.showModal();
    return () => {
      if (node?.open) node.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="cat-dialog"
      aria-labelledby="cat-delete-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <div className="cat-form">
        <h2 id="cat-delete-title">Delete {name}?</h2>
        <p className="cat-hint">
          This removes <strong>{name}</strong> from your active catalogue. It will no longer be listed or editable.
          Orders that already include it keep the product name and price.
        </p>
        <div className="cat-form-actions">
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-danger" type="button" disabled={busy} onClick={onConfirm}>
            {busy ? "Deleting…" : "Delete product"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
