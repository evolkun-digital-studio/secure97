"use client";

import { useState } from "react";
import type { Post } from "@/lib/blog";
import { BlogCard } from "./blog-card";

export function BlogList({ posts }: { posts: Post[] }) {
  const categories = ["All", ...Array.from(new Set(posts.map((p) => p.category)))];
  const [active, setActive] = useState("All");
  const shown = active === "All" ? posts : posts.filter((p) => p.category === active);
  const [featured, ...rest] = shown;

  return (
    <>
      <div role="tablist" aria-label="Filter by category" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        {categories.map((c) => (
          <button
            key={c}
            role="tab"
            aria-selected={active === c}
            onClick={() => setActive(c)}
            className={`h-10 shrink-0 rounded-full border px-5 text-sm transition ${
              active === c ? "border-lime bg-lime text-ink" : "border-line text-muted hover:border-lime/40 hover:text-text"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {featured && (
        <div className="mt-10">
          <BlogCard post={featured} featured />
        </div>
      )}

      {rest.length > 0 && (
        <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((p) => (
            <li key={p.slug}>
              <BlogCard post={p} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
