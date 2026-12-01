
import { useEffect, useState } from "react";

function App() {
  const [message, setMessage] = useState("Checking backend connection...");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("http://127.0.0.1:8000/api/v1/health/")
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend returned an error.");
        }

        return response.json();
      })
      .then((data) => {
        setMessage(data.message);
        setError("");
      })
      .catch(() => {
        setMessage("");
        setError("Could not connect to the TaskFlow backend.");
      });
  }, []);

  return (
    <div>
      <h1>TaskFlow</h1>
      {message && <p>{message}</p>}
      {error && <p>{error}</p>}
    </div>
  );
}

export default App;
