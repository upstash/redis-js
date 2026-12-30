import client from "./redis"

export async function getUsers() {
  let keys = await client.get<string[]>('users');

  if (!keys) {
    // If no keys found, insert sample data
    keys = ['user:1', 'user:2'];
    await Promise.all([
      client.set('users', keys),
      client.hset('user:1', {'username': 'Adam', 'birthday': '1990-01-01'}),
      client.hset('user:2', {'username': 'Eve', 'birthday': '1980-01-05'}),
    ]);
  }

  const users = await Promise.all(
    keys.map((key) => client.hmget<{username: string, birthday: string}>(key, 'username', 'birthday'))
  );
  return users.filter((user) => user !== null);
}
