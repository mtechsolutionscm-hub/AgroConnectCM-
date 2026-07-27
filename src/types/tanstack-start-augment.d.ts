// Force-load TanStack Start's module augmentation on `@tanstack/router-core`
// so `createFileRoute({ server: { handlers } })` is typed everywhere,
// even in route files that don't directly import from @tanstack/react-start.
import "@tanstack/react-start";
import "@tanstack/start-client-core";
