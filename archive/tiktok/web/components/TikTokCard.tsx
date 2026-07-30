"use client";

import { useMemo, useState } from "react";
import type { TikTokRecord } from "@/lib/types";
import type { TikTokProduct } from "@/lib/parseSync";
import { parseTikTokProducts, tiktokGmvToNumber } from "@/lib/parseSync";
import { money } from "@/lib/format";
import SortableHeader from "./SortableHeader";

export default function TikTokCard({ record }: { record: TikTokRecord }) {
  if (record.error) {
    return (
      <div className="card">
        <div className="card-head">
          <div>
            <h3>{record.shop}</h3>
            <div className="meta">TikTok Shop — sync gagal</div>
          </div>
        </div>
        <div className="insight critical">
          <span className="dot" />
          <div>
            <b>{record.error}</b>
            {record.refreshCommand ? <span>Jalankan: {record.refreshCommand}</span> : null}
          </div>
        </div>
      </div>
    );
  }

  const products = parseTikTokProducts(record.shopPerformanceRenderedText ?? "");
  const totalGmv = products.reduce((sum, p) => sum + tiktokGmvToNumber(p.gmv), 0);
  const withGmv = products.filter((p) => tiktokGmvToNumber(p.gmv) > 0);
  const topProduct = [...products].sort((a, b) => tiktokGmvToNumber(b.gmv) - tiktokGmvToNumber(a.gmv))[0];

  const adsText = record.adsDashboardRenderedText ?? "";
  const hasGmvMax = /GMV Max/.test(adsText);
  const hasCampaign = /Campaign/.test(adsText);

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{record.shop}</h3>
          <div className="meta">7 hari terakhir</div>
        </div>
      </div>
      <div className="tiktok-hero">
        <span className="value">{money(totalGmv)}</span>
        <span className="of">
          total GMV, {withGmv.length} dari {products.length} produk
        </span>
      </div>
      {topProduct && tiktokGmvToNumber(topProduct.gmv) > 0 ? (
        <p className="table-note" style={{ marginTop: -8, marginBottom: 14 }}>
          Produk terlaris: <strong>{topProduct.name}</strong> — {topProduct.gmv}
        </p>
      ) : null}
      <div className="ads-row" style={{ borderTop: "none", paddingTop: 0 }}>
        <span className="k">Iklan</span>
        <span className="badges">
          {hasGmvMax ? <span className="badge ongoing">GMV Max</span> : null}
          {hasCampaign ? <span className="badge">Campaign terdeteksi</span> : null}
          {!hasGmvMax && !hasCampaign ? <span className="badge">data belum cukup</span> : null}
        </span>
      </div>
    </div>
  );
}

// "40,65RB" -> 40650, "972" -> 972 — dipakai untuk sort, bukan tampilan (tampilan tetap teks asli).
function parseRb(value: string): number {
  const cleaned = value.replace(/\./g, "").replace(",", ".");
  if (cleaned.endsWith("RB")) return parseFloat(cleaned.slice(0, -2)) * 1000;
  const n = parseFloat(cleaned);
  return Number.isNaN(n) ? 0 : n;
}

function parseCtr(value: string): number {
  const n = parseFloat(value.replace(",", ".").replace("%", ""));
  return Number.isNaN(n) ? 0 : n;
}

function parseCount(value: string): number {
  const n = parseInt(value.replace(/[^\d]/g, ""), 10);
  return Number.isNaN(n) ? 0 : n;
}

type TikTokSortKey = "viewers" | "uniqueClicks" | "ctr" | "buyers" | "orders" | "gmv";

function tiktokSortValue(p: TikTokProduct, key: TikTokSortKey): number {
  switch (key) {
    case "viewers":
      return parseRb(p.viewers);
    case "uniqueClicks":
      return parseRb(p.uniqueClicks);
    case "ctr":
      return parseCtr(p.ctr);
    case "buyers":
      return parseCount(p.buyers);
    case "orders":
      return parseCount(p.orders);
    case "gmv":
      return tiktokGmvToNumber(p.gmv);
  }
}

export function TikTokProductTable({ record }: { record: TikTokRecord }) {
  const products = parseTikTokProducts(record.shopPerformanceRenderedText ?? "");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<TikTokSortKey>("viewers");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const handleSort = (key: TikTokSortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = products.filter((p) => !q || p.name.toLowerCase().includes(q));
    const dirMul = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => dirMul * (tiktokSortValue(a, sortKey) - tiktokSortValue(b, sortKey)));
  }, [products, query, sortKey, sortDir]);

  if (products.length === 0) {
    return <p className="table-note">Data produk belum tersedia.</p>;
  }

  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Cari produk (${products.length} produk)...`}
        className="product-search-input"
        style={{ marginBottom: 12 }}
        aria-label={`Cari produk TikTok ${record.shop}`}
      />
      {sorted.length === 0 ? (
        <p className="table-note">Tidak ada produk yang cocok dengan &quot;{query}&quot;.</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th style={{ width: 28 }}>#</th>
                <th>Produk</th>
                <SortableHeader label="Penonton" sortKeyName="viewers" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortableHeader label="Klik Unik" sortKeyName="uniqueClicks" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortableHeader label="CTR" sortKeyName="ctr" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortableHeader label="Pembeli" sortKeyName="buyers" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortableHeader label="Pesanan" sortKeyName="orders" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                <SortableHeader label="GMV" sortKeyName="gmv" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
              </tr>
            </thead>
            <tbody>
              {sorted.map((p, idx) => {
                const hasSales = p.buyers !== "0" && p.buyers !== "-";
                return (
                  <tr key={p.id || idx}>
                    <td className="rank">{idx + 1}</td>
                    <td className="title">{p.name}</td>
                    <td className="num">{p.viewers}</td>
                    <td className="num">{p.uniqueClicks}</td>
                    <td className="num">{p.ctr}</td>
                    <td className="num">{hasSales ? <span className="atc-flag">{p.buyers}</span> : p.buyers}</td>
                    <td className="num">{p.orders}</td>
                    <td className={`num ${tiktokGmvToNumber(p.gmv) === 0 ? "zero-flag" : ""}`}>{p.gmv}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="table-note">
            Menampilkan {sorted.length} dari {products.length} produk{query ? ` yang cocok dengan "${query}"` : ""}.
          </p>
        </div>
      )}
    </div>
  );
}
