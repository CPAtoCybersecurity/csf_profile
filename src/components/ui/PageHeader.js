import React from 'react';

/** Title, one line of context, and the page's actions. Every page starts with one. */
const PageHeader = ({ title, description, badge, children }) => (
  <div className="page-header">
    <div className="page-header-text">
      <h1 className="page-title">{title}{badge}</h1>
      {description && <p className="page-description">{description}</p>}
    </div>
    {children && <div className="page-actions">{children}</div>}
  </div>
);

export default PageHeader;
