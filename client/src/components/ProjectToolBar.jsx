import {
  countProjectChecklists,
  countProjectDocs,
  countProjectSchedule,
  countProjectTodos,
} from '../services/taskApi.js';

export function ProjectToolBar({
  project,
  activeTool = 'hub', // 'hub' | 'todos' | 'checklist' | 'docs' | 'schedule'
  onBackHome,
  onSelectTool,
}) {
  const todoStats = countProjectTodos(project);
  const checklistStats = countProjectChecklists(project);
  const docStats = countProjectDocs(project);
  const scheduleStats = countProjectSchedule(project);

  const tools = [
    {
      id: 'hub',
      label: 'Overview',
      icon: 'grid_view',
      count: null,
    },
    {
      id: 'todos',
      label: 'To-dos',
      icon: 'checklist',
      count: `${todoStats.done}/${todoStats.total}`,
    },
    {
      id: 'checklist',
      label: 'Checklist',
      icon: 'fact_check',
      count: `${checklistStats.completedItems}/${checklistStats.totalItems}`,
    },
    {
      id: 'docs',
      label: 'Docs & Files',
      icon: 'folder_open',
      count: docStats.total,
    },
    {
      id: 'schedule',
      label: 'Schedule',
      icon: 'calendar_month',
      count: scheduleStats.upcoming + scheduleStats.datedTodos,
    },
  ];

  return (
    <div className="proj-toolbar" role="region" aria-label={`${project.title} workspace navigation`}>
      <nav className="proj-toolbar-crumb" aria-label="Project breadcrumb">
        <button type="button" className="proj-crumb-link" onClick={onBackHome}>
          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
            arrow_back
          </span>
          <span>Projects</span>
        </button>
        <span className="proj-crumb-sep" aria-hidden="true">/</span>
        <button
          type="button"
          className={`proj-crumb-current ${activeTool === 'hub' ? 'is-hub' : ''}`}
          onClick={() => onSelectTool('hub')}
          title={`Go to ${project.title} home`}
        >
          {project.title}
        </button>
      </nav>

      <div className="proj-tool-tabs" role="tablist" aria-label="Project tools">
        {tools.map((tool) => {
          const isActive = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`proj-tool-tab ${isActive ? 'active' : ''}`}
              onClick={() => onSelectTool(tool.id)}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                {tool.icon}
              </span>
              <span>{tool.label}</span>
              {tool.count !== null && (
                <span className="proj-tool-tab-count">{tool.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
