import clsx from 'clsx';

/** Joins class names; accepts strings, arrays and { class: condition } objects. */
export function cn(...inputs) {
  return clsx(inputs);
}
