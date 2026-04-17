import React from 'react';
import { PRIESTS } from '../../utils/constants';
import Select from '../ui/Select';

export default function PriestSelector({ value, onChange }) {
  return (
    <Select
      label="Sacerdote"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {PRIESTS.map((p) => (
        <option key={p.id} value={p.name}>
          {p.name}
        </option>
      ))}
    </Select>
  );
}
