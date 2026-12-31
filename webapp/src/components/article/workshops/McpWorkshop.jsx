import ProjectWorkshop from './ProjectWorkshop.jsx';
import chapters from './mcpChapters.json';

const config = {
  episode: 14,
  recording: 'mcp14',
  title: 'Build Your Own MCP Server in Python',
  duration: '1:49:06',
  bundle: 'MCP-Workshop.zip',
  lab: 'shelf-mcp-lab',
  sourceDescription: 'Server, client, tests, SQLite storage and Dockerfile',
  reference: {
    href: 'https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle',
    label: 'MCP specification',
    detail: 'Compare the handshake with chapter 6'
  }
};

export default function McpWorkshop({ replay }) {
  return <ProjectWorkshop replay={replay} config={config} chapters={chapters} />;
}
