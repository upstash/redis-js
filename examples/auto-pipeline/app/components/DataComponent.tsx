import client from "../data/redis"
import { getEvents } from "../data/getEvents";
import { getUsers } from "../data/getUsers";

const List = ({ title, rows }: { title: string; rows: { name: string; detail: string }[] }) => (
  <section className="mt-8">
    <h2 className="font-medium">{title}</h2>
    <ul className="mt-2 divide-y divide-neutral-200 rounded-md border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
      {rows.map(row =>
        <li key={row.name} className="flex justify-between gap-4 px-4 py-3">
          <span>{row.name}</span>
          <span className="tabular-nums text-neutral-600 dark:text-neutral-400">{row.detail}</span>
        </li>
      )}
    </ul>
  </section>
);

const DataComponent = async () => {
  const [ users, events ] = await Promise.all([
    getUsers(),
    getEvents()
  ])

  // @ts-expect-error pipelineCounter is accessible but not available in the type
  const counter = client.pipelineCounter

  return (
    <>
      <List
        title="Users"
        rows={users.map(user => ({ name: user.username, detail: user.birthday }))}
      />
      <List
        title="Events"
        rows={events.map(event => ({ name: event.name, detail: event.date }))}
      />

      <section className="mt-8 border-t border-neutral-200 pt-6 dark:border-neutral-800">
        <h2 className="font-medium">Pipelines sent: <span className="tabular-nums">{counter}</span></h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Total since the server started. Reload the page to see it grow by two, one per round of commands.
        </p>
      </section>
    </>
  );
};

export default DataComponent;
