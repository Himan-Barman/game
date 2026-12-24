'use client';

import { useEffect, useRef, type ComponentPropsWithoutRef } from 'react';

type Props = Omit<ComponentPropsWithoutRef<'dialog'>, 'open' | 'onClose' | 'onClick' | 'onPointerDown'> & {
  open: boolean;
  onClose: () => void;
};

export function DismissibleDialog({open,onClose,children,...props}: Props) {
  const dialogRef=useRef<HTMLDialogElement>(null);
  const startedOutside=useRef(false);

  useEffect(() => {
    const dialog=dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const isBackdrop=(event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target!==event.currentTarget) return false;
    const {left,right,top,bottom}=event.currentTarget.getBoundingClientRect();
    return event.clientX<left || event.clientX>right || event.clientY<top || event.clientY>bottom;
  };

  return <dialog {...props} ref={dialogRef}
    onClose={event => { if (open && !event.currentTarget.open) onClose(); }}
    onPointerDown={event => { startedOutside.current=isBackdrop(event); }}
    onClick={event => {
      if (startedOutside.current && isBackdrop(event)) event.currentTarget.close();
      startedOutside.current=false;
    }}
  >{children}</dialog>;
}
