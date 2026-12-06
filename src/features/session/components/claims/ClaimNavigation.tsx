import { Button } from '@/components/ui/Button';

import type { Claim } from '../../types';

interface ClaimNavigationProps {
    claims: ReadonlyArray<Claim>;
    disabled: boolean;
    onSelect: (claim: Claim) => void;
    selectedClaim: Claim;
    selectedIndex: number;
}

export function ClaimNavigation({
    claims,
    disabled,
    onSelect,
    selectedClaim,
    selectedIndex,
}: ClaimNavigationProps) {
    return (
        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-ink-muted">
            <Button
                className="min-h-0 rounded-md bg-transparent px-2 py-1 text-xs font-normal text-ink-muted hover:bg-surface hover:text-ink"
                disabled={disabled || selectedIndex <= 0}
                onClick={() => onSelect(claims[selectedIndex - 1] ?? selectedClaim)}
                size="sm"
                variant="secondary"
            >
                Previous
            </Button>
            <span aria-live="polite">
                {selectedIndex + 1} of {claims.length}
            </span>
            <Button
                className="min-h-0 rounded-md bg-transparent px-2 py-1 text-xs font-normal text-ink-muted hover:bg-surface hover:text-ink"
                disabled={disabled || selectedIndex >= claims.length - 1}
                onClick={() => onSelect(claims[selectedIndex + 1] ?? selectedClaim)}
                size="sm"
                variant="secondary"
            >
                Next claim
            </Button>
        </div>
    );
}
