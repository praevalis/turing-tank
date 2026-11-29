import { TuringError } from '@/server/platform/errors';

export class AssetAlreadyRegisteredError extends TuringError {
    public constructor() {
        super(
            'asset_already_registered',
            'The deck asset storage location is already registered.',
            { kind: 'state_conflict' },
        );
    }
}
