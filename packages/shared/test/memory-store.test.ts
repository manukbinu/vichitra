import { MemoryContentStore } from '../src/index.ts';
import { runContentStoreContract } from '../src/testing/contract.ts';

runContentStoreContract('memory', () => new MemoryContentStore());
