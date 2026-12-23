import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { AdminActionsSlotContext } from './adminPageContext';

/** Tampilkan tombol/tab halaman di sisi kanan judul halaman admin. */
export default function AdminPageActions({ children }) {
  const slot = useContext(AdminActionsSlotContext);
  return slot ? createPortal(children, slot) : null;
}
