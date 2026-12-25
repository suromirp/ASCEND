import type { ReactNode } from 'react';
import { SettingsList } from '../SettingsList';
import { Sheet } from '../Sheet';

// The sheet of a row that bundles more choices, with the same summary per choice as on a page. A choice with more
// options opens its own sheet on top of this one.
export function BundleSheet({
  eyebrow,
  title,
  line,
  onClose,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  line?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Sheet eyebrow={eyebrow} title={title} line={line} onClose={onClose}>
      <SettingsList>{children}</SettingsList>
      {footer}
    </Sheet>
  );
}
