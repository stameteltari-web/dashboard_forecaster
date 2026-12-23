import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/form';

/** Tombol aksi baris tabel admin. name dipakai sebagai label aksesibilitas; children = tombol tambahan di kiri. */
export default function RowActions({ name, onEdit, onDelete, children }) {
  return (
    <div className="flex justify-end gap-1.5">
      {children}
      {onEdit && <Button variant="secondary" size="sm" icon={Pencil} onClick={onEdit} aria-label={`Edit ${name}`} title="Edit" />}
      {onDelete && <Button variant="danger" size="sm" icon={Trash2} onClick={onDelete} aria-label={`Hapus ${name}`} title="Hapus" />}
    </div>
  );
}
