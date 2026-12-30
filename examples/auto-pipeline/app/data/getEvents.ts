import client from "./redis"

export async function getEvents() {
  let keys = await client.get<string[]>('events');

  if (!keys) {
    // If no keys found, insert sample data
    keys = ['event:1', 'event:2'];
    await Promise.all([
      client.set('events', keys),
      client.hset('event:1', {'name': 'Sample Event 1', 'date': '2024-05-13'}),
      client.hset('event:2', {'name': 'Sample Event 2', 'date': '2024-05-14'}),
    ]);
  }

  const events = await Promise.all(
    keys.map((key) => client.hmget<{name: string, date: string}>(key, 'name', 'date'))
  );
  return events.filter((event) => event !== null);
}
