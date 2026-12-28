// A text that may get shorter while you read keeps the room of the longer one, so nothing below it moves under your
// finger.

export function ReservedText({ text, room }: { text: string; room: string }) {
  return (
    <span className="grid">
      <span className="col-start-1 row-start-1">{text}</span>
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">{room}</span>
    </span>
  );
}
