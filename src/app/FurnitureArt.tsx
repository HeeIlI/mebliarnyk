import type { Furniture } from '@/domain';

const drawings = {
  bed: (
    <>
      <path
        fill="var(--wood-dark)"
        d="M7 13 37 3l2 27L7 41zM15 38l7 3v8l-7-3zM61 52h7v13h-7zM87 36l6-2v9l-6 4z"
      />
      <path fill="var(--wood)" d="M10 14 41 5v24L10 40zM10 33l51 18v10L10 42z" />
      <path fill="var(--wood-light)" d="m7 13 30-10 4 2-31 9zM61 51l32-17v10L61 61z" />
      <path fill="var(--cloth-deep)" d="M11 27l50 17 32-14v7L61 54 11 35z" />
      <path fill="var(--linen)" stroke="var(--line)" d="M11 27 41 17l52 13-32 17z" />
      <path fill="var(--blue)" d="m33 34 28-12 32 9v6L61 54 33 44z" />
      <path fill="var(--blue-light)" d="M32 34 61 22l32 9-32 16z" />
      <path
        fill="var(--surface)"
        stroke="var(--line)"
        d="m13 24 12-4 9 4-12 4zM28 19l12-4 9 4-12 4z"
      />
      <path fill="none" stroke="var(--linen)" strokeWidth="2" d="m38 37 30-13" />
    </>
  ),
  sofa: (
    <>
      <path fill="var(--wood-dark)" d="M13 38h5v9l-5-2zm49 13h5v11h-5zm21-9 5-2v8l-5 2z" />
      <path fill="var(--cloth-deep)" d="M9 25 33 16l58 12v16L65 58 9 41z" />
      <path fill="var(--cloth)" d="M29 9q0-5 7-3l25 7v22l-32-9zm33 5 23 7q5 1 5 5v13l-28-5z" />
      <path
        fill="var(--cloth-light)"
        d="M31 7q2-4 7-3l23 6 3 2-5 2zm31 7 5-3 22 6q6 2 4 6l-4 4q0-4-5-6zM10 28 30 20l25 7-20 9zm27 9 20-9 28 8-22 11z"
      />
      <path fill="var(--cloth)" d="M10 28l25 8v6l-25-8zm27 9 26 10v6l-26-10z" />
      <path fill="var(--cloth-deep)" d="M8 23l7 3v17l-7-3zm54 17 30-14v17L65 57l-7-2V41z" />
      <path fill="var(--cloth)" d="m15 26 18-8v6l-18 9zm43 15 7 2v14l-7-2z" />
      <path fill="var(--cloth-light)" d="m8 23 19-8 6 3-18 8zm50 18 27-14 7 2-27 14z" />
      <path fill="var(--wood-light)" d="m28 16 12 1 2 11-12-1z" />
    </>
  ),
  table: (
    <>
      <path
        fill="var(--wood-dark)"
        d="M12 28h5v24h-5zm42 8h6v29h-6zm30-14h5v26h-5zM42 14h5v26h-5z"
      />
      <path fill="var(--wood)" d="M7 22 43 8l51 13v6L57 44 7 28z" />
      <path fill="var(--wood-light)" d="M7 22 43 8l51 13-37 17z" />
      <path fill="var(--wood-dark)" d="M57 38l37-17v6L57 44z" />
      <path fill="var(--cloth-deep)" d="m33 19 13-5 11 3-13 6z" />
      <path fill="var(--linen)" d="m33 17 13-5 11 3-13 6z" />
    </>
  ),
  wardrobe: (
    <>
      <path fill="var(--wood-dark)" d="M24 11 59 2 77 9v44L41 65 24 56z" />
      <path fill="var(--wood-light)" d="M24 11 59 2 77 9 41 19z" />
      <path fill="var(--wood)" d="M41 19 77 9v42L41 62z" />
      <path stroke="var(--wood-dark)" fill="none" d="M59 14v43M41 46l36-11M41 54l36-11" />
      <path
        stroke="var(--linen)"
        strokeWidth="2"
        strokeLinecap="round"
        d="M55 28v6m8-8v6m-8 14 8-2m-8 10 8-2"
      />
    </>
  ),
  chair: (
    <>
      <path
        fill="var(--wood-dark)"
        d="M30 10h4v45h-4zm25-6h4v40h-4zm-9 32h4v28h-4zm20-5h4v24h-4z"
      />
      <path fill="var(--wood-light)" d="M29 9 54 2l6 2-26 8zM30 33l26-7 15 6-24 9z" />
      <path fill="var(--wood)" d="M34 12 60 4v14l-26 8zM30 33l17 8 24-9v5l-24 9-17-8z" />
      <path fill="var(--cloth-deep)" d="M30 29 56 21l15 6v6l-24 8-17-8z" />
      <path fill="var(--cloth)" d="M30 29 56 21l15 6-24 9z" />
    </>
  ),
};
export function FurnitureArt({ kind }: { kind: Furniture['categoryId'] }) {
  return (
    <svg className="furniture-art" viewBox="0 0 100 70" aria-hidden="true">
      <ellipse cx="51" cy="55" rx="35" ry="8" fill="var(--ink)" opacity=".065" />
      {drawings[Object.hasOwn(drawings, kind) ? (kind as keyof typeof drawings) : 'table']}
    </svg>
  );
}
