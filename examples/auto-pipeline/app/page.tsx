import { connection } from 'next/server';
import DataComponent from './components/DataComponent'

const HomePage = async () => {
  // Render on every request instead of at build time
  await connection();

  return (
    <main className="mx-auto max-w-[640px] px-6 py-16">
      <h1 className="text-2xl font-semibold">Auto-pipelining with Upstash Redis</h1>
      <p className="mt-2 text-neutral-600 dark:text-neutral-400">
        Users and events load in parallel. The client sends their commands together, in as few HTTP requests as possible.
      </p>
      <DataComponent />
    </main>
  );
};

export default HomePage;
