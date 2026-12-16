// Isolate clock ranges, leaving the surrounding prose in its own reading direction.
export default function OpeningHours({ hours }: { hours: string }) {
  return (
    <span dir="auto">
      {hours.split(/(\p{Nd}{1,2}:\p{Nd}{2}\s*[-–—]\s*\p{Nd}{1,2}:\p{Nd}{2})/u).map((part, index) =>
        index % 2 ? <bdi dir="ltr" className="inline-block max-w-full" key={index}>{part}</bdi> : part,
      )}
    </span>
  );
}
