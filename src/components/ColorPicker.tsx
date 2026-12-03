import { GAME_CONFIG } from '../config/gameConfig';

interface Props {
  value: string;
  onChange: (color: string) => void;
}

/** タグの色を選ぶ */
export function ColorPicker({ value, onChange }: Props) {
  return (
    <div className="color-picker" role="radiogroup" aria-label="タグの色">
      {GAME_CONFIG.tag.colors.map((color, i) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={color === value}
          aria-label={`色${i + 1}`}
          className={color === value ? 'color-swatch is-selected' : 'color-swatch'}
          style={{ background: color }}
          onClick={() => onChange(color)}
        />
      ))}
    </div>
  );
}
