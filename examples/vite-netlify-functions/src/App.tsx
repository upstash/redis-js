import { useEffect, useState } from "react";

export default function App() {
  const [views, setViews] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/views")
      .then((res) => res.json())
      .then((data) => setViews(data.views));
  }, []);

  return <h1>{views === null ? "Loading..." : `${views} views`}</h1>;
}
