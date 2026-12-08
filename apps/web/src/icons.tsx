const icon = (path: string) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);

export const BoardsIcon = icon("M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z");
export const PlusIcon = icon("M12 5v14M5 12h14");
export const LinkIcon = icon(
  "M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1-1",
);
export const CheckIcon = icon("M5 13l4 4L19 7");
export const CloseIcon = icon("M6 6l12 12M18 6L6 18");
export const TrashIcon = icon("M4 7h16M10 11v6M14 11v6M5 7l1 12h12l1-12M9 7V4h6v3");
