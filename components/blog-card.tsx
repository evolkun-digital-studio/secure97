import Image from "next/image";
import Link from "next/link";
import { formatDate, type Post } from "@/lib/blog";

export function BlogCard({ post, featured = false }: { post: Post; featured?: boolean }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className={`card-premium group flex h-full overflow-hidden rounded-3xl transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgba(144,247,62,0.3)] ${
        featured ? "flex-col lg:flex-row" : "flex-col"
      }`}
    >
      <div className={`relative overflow-hidden ${featured ? "aspect-[16/10] lg:aspect-auto lg:w-[58%]" : "aspect-[16/10]"}`}>
        <Image
          src={post.cover}
          unoptimized={post.cover.startsWith("http")}
          alt=""
          fill
          sizes={featured ? "(min-width:1024px) 680px, 100vw" : "(min-width:1024px) 380px, (min-width:640px) 50vw, 100vw"}
          className="object-cover object-[50%_15%] transition duration-700 group-hover:scale-105"
          priority={featured}
        />
      </div>
      <div className={`flex flex-1 flex-col ${featured ? "p-7 sm:p-10 lg:justify-center" : "p-6"}`}>
        <p className="flex items-center gap-3 text-xs text-subtle">
          <span className="rounded-full bg-lime/10 px-2.5 py-1 text-lime">{post.category}</span>
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          <span>· {post.readMinutes} min read</span>
        </p>
        <h3 className={`mt-4 font-medium tracking-[-0.02em] text-white ${featured ? "text-2xl sm:text-[32px] sm:leading-tight" : "text-lg leading-snug"}`}>
          {post.title}
        </h3>
        <p className={`mt-3 text-sm leading-relaxed text-muted ${featured ? "sm:text-base" : "line-clamp-2"}`}>{post.excerpt}</p>
        <span className="mt-auto pt-5 text-sm text-lime">Read article →</span>
      </div>
    </Link>
  );
}
