import { useEffect, useState } from "react";
import { type BoardInfo, db } from "./db";
import { CloseIcon, PlusIcon, TrashIcon } from "./icons";
import { parseLink } from "./link";

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function ago(time: number) {
  const minutes = Math.round((time - Date.now()) / 60_000);
  if (minutes > -60) return relative.format(minutes, "minute");
  if (minutes > -60 * 24) return relative.format(Math.round(minutes / 60), "hour");
  return relative.format(Math.round(minutes / 60 / 24), "day");
}

export const newBoard = () => location.assign(location.pathname);

/** The boards saved in this browser. */
export function Boards({ current, onClose }: { current: string; onClose: () => void }) {
  const [boards, setBoards] = useState<BoardInfo[] | null>(null);
  /** Board awaiting a second click to be deleted. */
  const [doomed, setDoomed] = useState("");
  const [pasted, setPasted] = useState("");
  const [bad, setBad] = useState(false);
  const load = async () => setBoards(await db.info.orderBy("updated").reverse().toArray());

  useEffect(() => {
    void load();
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    addEventListener("keydown", escape, true);
    return () => removeEventListener("keydown", escape, true);
  }, []);

  const open = (board: BoardInfo) => {
    if (board.id === current) return onClose();
    location.assign(`#${encodeURIComponent(board.ticket)}`);
  };

  const remove = async (id: string) => {
    await db.transaction("rw", db.info, db.boards, db.files, async () => {
      await db.info.delete(id);
      await db.boards.delete(id);
      await db.files.where("board").equals(id).delete();
    });
    await load();
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <section
        className="card boards"
        role="dialog"
        aria-label="My boards"
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <h2>My boards</h2>
            <p>Saved in this browser only</p>
          </div>
          <button type="button" className="ghost icon" aria-label="Close" onClick={onClose}>
            {CloseIcon}
          </button>
        </header>
        <form
          className="join"
          onSubmit={(event) => {
            event.preventDefault();
            const ticket = parseLink(pasted);
            setBad(!ticket);
            if (ticket) location.assign(`#${encodeURIComponent(ticket)}`);
          }}
        >
          <input
            aria-label="Board link"
            aria-invalid={bad}
            placeholder="Paste a board link to join"
            value={pasted}
            onChange={(event) => {
              setPasted(event.target.value);
              setBad(false);
            }}
          />
          <button type="submit" disabled={!pasted.trim()}>
            Join
          </button>
          {bad && <small role="alert">That is not a board link.</small>}
        </form>
        <ul>
          <li>
            <button type="button" className="tile create" onClick={newBoard}>
              {PlusIcon}
              New board
            </button>
          </li>
          {boards?.map((board) => (
            <li key={board.id} className={board.id === current ? "tile current" : "tile"}>
              <button
                type="button"
                className="preview"
                aria-label={`Open ${board.name || "untitled board"}`}
                onClick={() => open(board)}
              >
                {board.preview ? <img src={board.preview} alt="" /> : <span>Empty board</span>}
              </button>
              <input
                aria-label="Board name"
                defaultValue={board.name}
                placeholder="Untitled board"
                maxLength={60}
                onChange={(event) => void db.info.update(board.id, { name: event.target.value })}
              />
              <footer>
                <small>{ago(board.updated)}</small>
                {board.id === current ? (
                  <span className="badge">Open</span>
                ) : doomed === board.id ? (
                  <button
                    type="button"
                    className="danger"
                    autoFocus
                    onBlur={() => setDoomed("")}
                    onClick={() => void remove(board.id)}
                  >
                    Delete?
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ghost icon"
                    aria-label="Delete board"
                    title="Delete from this browser"
                    onClick={() => setDoomed(board.id)}
                  >
                    {TrashIcon}
                  </button>
                )}
              </footer>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
