import { useState } from "react";

interface CounterProps {
  start?: number;
}

export default function Tsdemo(): JSX.Element {
  const [count, setCount] = useState<number>(0);
  const start: number = 0;
  return (
    <div style={{ fontFamily: "sans-serif", textAlign: "center", paddingTop: 100 }}>
      <h1>Count: {count}</h1>
      <button
        onClick={() => setCount((c: number) => c + 1)}
        style={{ fontSize: 20, padding: "8px 24px" }}
      >
        Increment
      </button>
    </div>
  );
}
