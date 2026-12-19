interface Props { name: string; hue?: number; photo?: string | null; size?: number }

export function Avatar({ name, hue = 265, photo, size = 44 }: Props) {
  if (photo) {
    return <img className="av" src={photo} alt="" style={{ width: size, height: size, objectFit: 'cover' }} />;
  }
  const initials = name.split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span
      className="av"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.38),
        background: `linear-gradient(135deg,hsl(${hue} 70% 55%),hsl(${(hue + 50) % 360} 70% 40%))`,
      }}
    >
      {initials || '?'}
    </span>
  );
}
