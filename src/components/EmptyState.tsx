import type { LucideIcon } from "lucide-react";
import { Button } from "./ui/button";
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  onAction,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty-state purposeful-empty">
      <span className="empty-icon">
        <Icon size={26} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action && onAction && <Button onClick={onAction}>{action}</Button>}
    </div>
  );
}
