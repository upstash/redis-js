import { connection } from 'next/server';
import DataComponent from './components/DataComponent'

const HomePage = async () => {
  // Render on every request instead of at build time
  await connection();

  return (
    <div>
      <h1>Home Page</h1>
      <DataComponent />
    </div>
  );
};

export default HomePage;
