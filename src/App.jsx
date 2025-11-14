import React, { useEffect, useState, useMemo } from "react";

export default function FearlessDraft() {
  // draft state
  const [champions, setChampions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // UI state
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [selectedChampion, setSelectedChampion] = useState(null);

  // Teams: 5 pick slots + bans
  const initial = {
    teamA: { picks: Array(5).fill(null) },
    teamB: { picks: Array(5).fill(null) },
    bans: [],
    turn: "A",
  };

  const [draft, setDraft] = useState(() => {
    try {
      const raw = localStorage.getItem("fearlessDraft.v1");
      return raw ? JSON.parse(raw) : initial;
    } catch (e) {
      return initial;
    }
  });

  useEffect(() => {
    localStorage.setItem("fearlessDraft.v1", JSON.stringify(draft));
  }, [draft]);

  // fetch champions
  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const vRes = await fetch(
          "https://ddragon.leagueoflegends.com/api/versions.json"
        );
        if (!vRes.ok) throw new Error("Failed to fetch versions");
        const versions = await vRes.json();
        const latest = versions[0];

        const url = `https://ddragon.leagueoflegends.com/cdn/${latest}/data/en_US/champion.json`;
        const res = await fetch(url);
        if (!res.ok) throw new Error("Failed to fetch champion list");
        const payload = await res.json();

        const list = Object.values(payload.data).map((c) => ({
          id: c.id,
          key: c.key,
          name: c.name,
          title: c.title,
          image: `https://ddragon.leagueoflegends.com/cdn/${latest}/img/champion/${c.image.full}`,
        }));

        if (mounted) {
          setChampions(list);
          setLoading(false);
        }
      } catch (e) {
        if (mounted) {
          setError(e.message || String(e));
          setLoading(false);
        }
      }
    }
    load();
    return () => (mounted = false);
  }, []);

  const blockedIds = useMemo(
    () =>
      new Set([
        ...draft.bans,
        ...draft.teamA.picks.filter(Boolean),
        ...draft.teamB.picks.filter(Boolean),
      ]),
    [draft]
  );

  function toggleBan(champId) {
    setDraft((d) => {
      const bans = new Set(d.bans);
      if (bans.has(champId)) bans.delete(champId);
      else bans.add(champId);
      return { ...d, bans: Array.from(bans) };
    });
  }

  function pickChampion(team, slotIndex, champId) {
    setDraft((d) => {
      if (d.bans.includes(champId)) return d;
      if (d.teamA.picks.includes(champId) || d.teamB.picks.includes(champId))
        return d;

      const next = JSON.parse(JSON.stringify(d));
      if (team === "A") next.teamA.picks[slotIndex] = champId;
      else next.teamB.picks[slotIndex] = champId;

      next.turn = next.turn === "A" ? "B" : "A";
      return next;
    });
  }

  function removePick(team, slotIndex) {
    setDraft((d) => {
      const next = JSON.parse(JSON.stringify(d));
      if (team === "A") next.teamA.picks[slotIndex] = null;
      else next.teamB.picks[slotIndex] = null;
      return next;
    });
  }

  function clearDraft() {
    setDraft(initial);
  }

  function randomizePicks() {
    setDraft((d) => {
      const next = JSON.parse(JSON.stringify(d));
      const pool = champions
        .map((c) => c.id)
        .filter((id) => !d.bans.includes(id));

      const picked = new Set(
        [...d.teamA.picks, ...d.teamB.picks].filter(Boolean)
      );
      const avail = pool.filter((id) => !picked.has(id));

      function fill(list) {
        for (let i = 0; i < list.length; i++) {
          if (!list[i]) {
            if (avail.length === 0) break;
            const idx = Math.floor(Math.random() * avail.length);
            list[i] = avail.splice(idx, 1)[0];
          }
        }
      }

      fill(next.teamA.picks);
      fill(next.teamB.picks);
      return next;
    });
  }

  function exportDraft() {
    const blob = new Blob([JSON.stringify(draft, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fearless-draft-${new Date().toISOString()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importDraft(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        setDraft(parsed);
      } catch {
        alert("Invalid draft file");
      }
    };
    reader.readAsText(file);
    e.target.value = null;
  }

  const filtered = champions.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.id.toLowerCase().includes(query.toLowerCase())
  );

  const champById = useMemo(() => {
    const map = new Map();
    champions.forEach((c) => map.set(c.id, c));
    return map;
  }, [champions]);

  return (
    <div className="max-w-7xl mx-auto p-4">
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-2">
        <h1 className="text-2xl font-extrabold">
          Fearless Draft — League of Legends
        </h1>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={randomizePicks}
            className="px-3 py-1 rounded bg-indigo-600 text-white"
          >
            Randomize
          </button>
          <button
            onClick={clearDraft}
            className="px-3 py-1 rounded bg-red-500 text-white"
          >
            Clear
          </button>
          <button
            onClick={exportDraft}
            className="px-3 py-1 rounded bg-green-600 text-white"
          >
            Export
          </button>
          <label className="px-3 py-1 bg-gray-200 rounded cursor-pointer">
            Import
            <input
              onChange={importDraft}
              type="file"
              accept="application/json"
              className="hidden"
            />
          </label>
        </div>
      </header>

      <main className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Teams */}
        <section className="lg:col-span-1 bg-white rounded shadow p-3 space-y-4">
          <h2 className="font-semibold text-lg">Draft Board</h2>

          {/* Team A */}
          <div>
            <h3 className="text-sm font-medium">Team A</h3>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mt-2">
              {draft.teamA.picks.map((p, i) => (
                <div key={i} className="border rounded p-1 text-center">
                  {p ? (
                    <>
                      <img
                        src={champById.get(p)?.image}
                        alt=""
                        className="w-12 h-12 mx-auto rounded"
                      />
                      <div className="text-xs truncate">
                        {champById.get(p)?.name}
                      </div>
                      <button
                        onClick={() => removePick("A", i)}
                        className="text-xs text-red-500 mt-1"
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <div className="text-xs text-gray-400">empty</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Team B */}
          <div>
            <h3 className="text-sm font-medium">Team B</h3>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 mt-2">
              {draft.teamB.picks.map((p, i) => (
                <div key={i} className="border rounded p-1 text-center">
                  {p ? (
                    <>
                      <img
                        src={champById.get(p)?.image}
                        alt=""
                        className="w-12 h-12 mx-auto rounded"
                      />
                      <div className="text-xs truncate">
                        {champById.get(p)?.name}
                      </div>
                      <button
                        onClick={() => removePick("B", i)}
                        className="text-xs text-red-500 mt-1"
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <div className="text-xs text-gray-400">empty</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Bans */}
          <div>
            <h3 className="text-sm font-medium">Bans</h3>
            <div className="flex gap-2 flex-wrap mt-2">
              {draft.bans.map((b) => (
                <div
                  key={b}
                  className="flex items-center gap-2 border rounded px-2 py-1"
                >
                  <img
                    src={champById.get(b)?.image}
                    alt=""
                    className="w-6 h-6 rounded"
                  />
                  <div className="text-xs truncate">
                    {champById.get(b)?.name}
                  </div>
                  <button
                    onClick={() => toggleBan(b)}
                    className="text-xs text-red-500"
                  >
                    x
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="text-xs text-gray-600">
            Turn:{" "}
            <span className="font-semibold">
              {draft.turn === "A" ? "Team A" : "Team B"}
            </span>
          </div>
        </section>

        {/* Champions */}
        <section className="lg:col-span-3 bg-white rounded shadow p-3">
          <div className="flex flex-col sm:flex-row items-center justify-between mb-3 gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search champions..."
              className="flex-1 border rounded px-3 py-2"
            />
          </div>

          {loading ? (
            <div>Loading champions...</div>
          ) : error ? (
            <div className="text-red-500">Error: {error}</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
              {filtered.map((c) => {
                const isBlocked = blockedIds.has(c.id);
                const isBanned = draft.bans.includes(c.id);
                return (
                  <div
                    key={c.id}
                    className={`border rounded overflow-hidden relative ${
                      isBlocked ? "opacity-60" : ""
                    }`}
                  >
                    <img
                      src={c.image}
                      alt={c.name}
                      className="w-full h-24 object-cover"
                    />
                    <div className="p-2 text-xs">
                      <div className="font-semibold truncate">{c.name}</div>
                      <div className="truncate text-gray-500">{c.title}</div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-1 p-2">
                      <button
                        onClick={() => toggleBan(c.id)}
                        disabled={isBanned}
                        className={`flex-1 text-xs py-1 rounded ${
                          isBanned
                            ? "bg-yellow-300"
                            : "bg-yellow-500 text-white"
                        }`}
                      >
                        {isBanned ? "Banned" : "Ban"}
                      </button>
                      <select
                        onChange={(e) =>
                          pickChampion(
                            e.target.value.split(":")[0],
                            Number(e.target.value.split(":")[1]),
                            c.id
                          )
                        }
                        defaultValue=""
                        className="text-xs py-1 px-2 rounded border"
                      >
                        <option value="">Pick →</option>
                        {[...Array(5)].map((_, i) => (
                          <option key={i} value={`A:${i}`}>
                            Team A slot {i + 1}
                          </option>
                        ))}
                        {[...Array(5)].map((_, i) => (
                          <option key={i + 5} value={`B:${i}`}>
                            Team B slot {i + 1}
                          </option>
                        ))}
                      </select>
                    </div>
                    {isBanned && (
                      <div className="absolute top-1 left-1 bg-red-600 text-white text-xs px-1 rounded">
                        BAN
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
