import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-midnight px-6 text-center text-white">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-glacier">404</p>
        <h1 className="mt-3 text-4xl font-bold">Trail not found</h1>
        <Link className="mt-6 inline-block text-glacier underline underline-offset-4" to="/">
          Return to base camp
        </Link>
      </div>
    </main>
  );
}
