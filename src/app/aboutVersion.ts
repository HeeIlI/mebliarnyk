import project from '../../desktop/Mebliarnyk.csproj?raw';

// The Windows host publishes this version. Vite supplies the revision independently.
export const appVersion = /<Version>([^<]+)<\/Version>/.exec(project)?.[1]?.trim() ?? '—';
