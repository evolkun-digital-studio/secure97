import { postId, type Post } from "@/lib/blog";

export type ArticleRow = Pick<Post, "title" | "slug" | "author" | "type" | "category" | "date" | "status" | "publishAt"> & { id: string };

export function toRows(posts: Post[]): ArticleRow[] {
  return posts.map((p) => ({
    id: postId(p),
    title: p.title,
    slug: p.slug,
    author: p.author,
    type: p.type,
    category: p.category,
    date: p.date,
    status: p.status,
    publishAt: p.publishAt,
  }));
}

