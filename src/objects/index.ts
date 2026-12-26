// One file per object kind; importing this registers them all (every .ts file in this folder).
import.meta.glob(['./*.ts', '!./index.ts'], { eager: true });
import '../strokes';
