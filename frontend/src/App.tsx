import { useState } from "react";
import { type ActiveSession, HomePage } from "./pages/HomePage.tsx";
import { WatchRoomPage } from "./pages/WatchRoomPage.tsx";

export function App() {
  const initialRoomCode =
    new URLSearchParams(window.location.search).get("room")?.toUpperCase() ?? "";
  const [session, setSession] = useState<ActiveSession | null>(null);

  if (!session) {
    return (
      <HomePage
        initialRoomCode={initialRoomCode}
        onEnterRoom={(next) => {
          const url = new URL(window.location.href);
          url.searchParams.set("room", next.roomCode);
          window.history.replaceState({}, "", url.toString());
          setSession(next);
        }}
      />
    );
  }

  return (
    <WatchRoomPage
      session={session}
      onExit={() => {
        const url = new URL(window.location.href);
        url.searchParams.delete("room");
        window.history.replaceState({}, "", url.toString());
        setSession(null);
      }}
    />
  );
}
