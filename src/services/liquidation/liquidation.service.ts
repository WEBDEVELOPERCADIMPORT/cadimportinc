export const WAREHOUSES = [
  "DELAWERE",
  "MARYLAN",
  "INDIANA",
  "NEW JERSEY",
  "OHIO",
] as const;

export type WarehouseName = (typeof WAREHOUSES)[number];

export interface LiquidationProduct {
  name: string;
  image: string;
  barcode: string;
  expiration_date: string; // YYYY-MM-DD
  warehouse: string;
}

interface ApiContentItem {
  id: string;
  data: LiquidationProduct;
  createdAt?: string;
  updatedAt?: string;
}

interface ApiContentMeta {
  total?: number;
  limit?: number;
  page?: number;
}

interface ApiContentListResponse {
  status?: string;
  message?: string;
  items?: ApiContentItem[];
  data?: ApiContentItem[];
  meta?: ApiContentMeta;
}

export interface LiquidationFilters {
  query?: string;
  warehouse?: string;
  expirationFrom?: string;
  expirationTo?: string;
}

const DEFAULT_PAGE_LIMIT = 100;

function getBackendConfig(): { baseUrl: string; apiKey: string } {
  const rawUrl =
    import.meta.env.BACKEND_API_URL ?? process.env.BACKEND_API_URL ?? "";
  const apiKey =
    import.meta.env.BACKEND_API_KEY ?? process.env.BACKEND_API_KEY ?? "";

  if (!rawUrl || !apiKey) {
    throw new Error(
      "Missing BACKEND_API_URL or BACKEND_API_KEY environment variables"
    );
  }

  return {
    baseUrl: rawUrl.replace(/\/+$/, ""),
    apiKey,
  };
}

async function fetchJson<T>(endpointPath: string): Promise<T | null> {
  const { baseUrl, apiKey } = getBackendConfig();
  const url = `${baseUrl}/${endpointPath.replace(/^\/+/, "")}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "x-api-key": apiKey,
      Accept: "application/json",
    },
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(
      `Backend API request failed (${response.status} ${response.statusText})`
    );
  }

  return (await response.json()) as T;
}

export function getLiquidationProductKey(
  product: Pick<LiquidationProduct, "barcode" | "warehouse">
): string {
  return `${product.barcode}-${product.warehouse}`;
}

function normalizeLiquidationProduct(
  record: unknown
): LiquidationProduct | null {
  if (!record || typeof record !== "object") return null;
  const candidate = record as Partial<LiquidationProduct>;

  if (
    !candidate.name ||
    !candidate.image ||
    !candidate.barcode ||
    !candidate.expiration_date ||
    !candidate.warehouse
  ) {
    return null;
  }

  return {
    name: String(candidate.name).trim(),
    image: String(candidate.image).trim(),
    barcode: String(candidate.barcode).trim(),
    expiration_date: String(candidate.expiration_date).trim(),
    warehouse: String(candidate.warehouse).trim().toUpperCase(),
  };
}

/**
 * Fetches published liquidation products from the backend API, automatically
 * paginating through all pages when `meta.total` exceeds a single page, and
 * applies optional filters by name/barcode, warehouse, and expiration date range.
 */
export async function fetchLiquidationProducts(
  filters?: LiquidationFilters
): Promise<LiquidationProduct[]> {
  const results: LiquidationProduct[] = [];
  let page = 1;

  const targetWarehouse =
    filters?.warehouse && filters.warehouse !== "ALL"
      ? filters.warehouse.trim().toUpperCase()
      : undefined;

  while (true) {
    const params = new URLSearchParams({
      limit: String(DEFAULT_PAGE_LIMIT),
      page: String(page),
    });

    if (targetWarehouse) {
      params.set("warehouse", targetWarehouse);
    }

    const payload = await fetchJson<ApiContentListResponse>(
      `content/liquidation?${params.toString()}`
    );

    if (!payload) break;

    const rawItems = payload.items ?? payload.data ?? [];
    const pageRecords = rawItems
      .map((item) => normalizeLiquidationProduct(item?.data))
      .filter((item): item is LiquidationProduct => item !== null);

    results.push(...pageRecords);

    const total = payload.meta?.total ?? results.length;
    if (results.length >= total || rawItems.length === 0) {
      break;
    }

    page += 1;
  }

  let items = results;

  if (targetWarehouse) {
    items = items.filter((item) => item.warehouse === targetWarehouse);
  }

  if (filters?.query) {
    const q = filters.query.trim().toLowerCase();
    if (q) {
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.barcode.toLowerCase().includes(q)
      );
    }
  }

  if (filters?.expirationFrom) {
    const from = filters.expirationFrom.trim();
    if (from) {
      items = items.filter((item) => item.expiration_date >= from);
    }
  }

  if (filters?.expirationTo) {
    const to = filters.expirationTo.trim();
    if (to) {
      items = items.filter((item) => item.expiration_date <= to);
    }
  }

  return items;
}
