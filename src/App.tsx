import { ContextMenuProvider } from './modules/contextMenu';
import { InkdeskWorkspace } from './modules/shell/InkdeskWorkspace';

export default function App() {
  return (
    <ContextMenuProvider defaultAreaId="writing-panel">
      <InkdeskWorkspace />
    </ContextMenuProvider>
  );
}
