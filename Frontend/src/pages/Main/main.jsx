import React, { useState, useEffect } from "react";
import "./main.css";

const Main = ({ selectedLanguage }) => {
    const [projects, setProjects] = useState([]);
    const [selectedProject, setSelectedProject] = useState(null);
    const [loading, setLoading] = useState(true);

    // Project structures based on language
    const projectStructures = {
        javascript: {
            name: "JavaScript Project",
            type: "Full Stack Web Development",
            description:
                "Modern JavaScript ecosystem with React, Node.js, and Express",
            structure: [
                {
                    folder: "src",
                    items: ["components", "pages", "services", "hooks", "utils"],
                },
                { folder: "public", items: ["index.html", "favicon.ico"] },
                { folder: "config", items: ["webpack.config.js", ".env"] },
                { folder: "tests", items: ["unit", "integration", "e2e"] },
            ],
            color: "#f7df1e",
        },
        python: {
            name: "Python Project",
            type: "Backend & Data Science",
            description:
                "Python framework with Django/Flask and data processing libraries",
            structure: [
                {
                    folder: "app",
                    items: ["models.py", "views.py", "urls.py", "serializers.py"],
                },
                { folder: "api", items: ["endpoints", "middleware", "auth"] },
                { folder: "utils", items: ["helpers.py", "decorators.py"] },
                { folder: "tests", items: ["test_models.py", "test_views.py"] },
            ],
            color: "#3776ab",
        },
        java: {
            name: "Java Project",
            type: "Enterprise Application",
            description: "Spring Boot framework with microservices architecture",
            structure: [
                {
                    folder: "src/main/java",
                    items: ["controller", "service", "repository", "model"],
                },
                {
                    folder: "src/main/resources",
                    items: ["application.yml", "templates"],
                },
                { folder: "src/test", items: ["unit", "integration"] },
                { folder: "config", items: ["pom.xml", "application.properties"] },
            ],
            color: "#007396",
        },
        csharp: {
            name: "C# Project",
            type: ".NET Application",
            description: ".NET Core framework with ASP.NET and Entity Framework",
            structure: [
                { folder: "Controllers", items: ["ApiController.cs"] },
                { folder: "Models", items: ["DbContext.cs", "Entities"] },
                { folder: "Services", items: ["BusinessLogic", "DataService"] },
                { folder: "Tests", items: ["UnitTests", "IntegrationTests"] },
            ],
            color: "#239120",
        },
        typescript: {
            name: "TypeScript Project",
            type: "Typed Full Stack",
            description: "TypeScript with strict typing, React, and Node.js backend",
            structure: [
                {
                    folder: "src",
                    items: ["types", "components", "services", "controllers"],
                },
                { folder: "dist", items: ["compiled JavaScript files"] },
                { folder: "tests", items: ["spec files"] },
                { folder: "config", items: ["tsconfig.json", "jest.config.js"] },
            ],
            color: "#3178c6",
        },
        react: {
            name: "React Project",
            type: "Frontend UI Library",
            description:
                "React with component-based architecture and state management",
            structure: [
                { folder: "src/components", items: ["Common", "Layout", "Features"] },
                { folder: "src/pages", items: ["Home", "About", "Projects"] },
                { folder: "src/hooks", items: ["useCustom.js"] },
                { folder: "src/state", items: ["Redux Store", "Contexts"] },
            ],
            color: "#61dafb",
        },
    };

    useEffect(() => {
        setLoading(true);
        setTimeout(() => {
            if (selectedLanguage && projectStructures[selectedLanguage]) {
                setProjects([projectStructures[selectedLanguage]]);
                setSelectedProject(projectStructures[selectedLanguage]);
            }
            setLoading(false);
        }, 600);
    }, [selectedLanguage]);

    return (
        <div className="main-container">
            <div className="background-blur"></div>

            <div className="main-content">
                <div className="header-section">
                    <h1 className="main-title">Project Explorer</h1>
                    <p className="main-subtitle">
                        Discover project structures and frameworks
                    </p>
                </div>

                {loading ? (
                    <div className="loading-spinner">
                        <div className="spinner"></div>
                        <p>Loading project structure...</p>
                    </div>
                ) : selectedProject ? (
                    <div className="projects-grid">
                        <div className="glass-card main-card">
                            <div
                                className="card-header"
                                style={{ borderLeftColor: selectedProject.color }}
                            >
                                <h2 className="project-name">{selectedProject.name}</h2>
                                <span
                                    className="project-type-badge"
                                    style={{ backgroundColor: selectedProject.color }}
                                >
                                    {selectedProject.type}
                                </span>
                            </div>

                            <p className="project-description">
                                {selectedProject.description}
                            </p>

                            <div className="structure-container">
                                <h3 className="structure-title">Project Structure</h3>
                                <div className="folder-tree">
                                    {selectedProject.structure.map((item, idx) => (
                                        <div key={idx} className="folder-item">
                                            <div className="folder-header">
                                                <span className="folder-icon">📁</span>
                                                <span className="folder-name">{item.folder}</span>
                                            </div>
                                            <div className="folder-contents">
                                                {item.items.map((subItem, subIdx) => (
                                                    <div key={subIdx} className="sub-item">
                                                        <span className="file-icon">📄</span>
                                                        <span className="file-name">{subItem}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="card-footer">
                                <button className="glass-button">Explore Project</button>
                                <button className="glass-button secondary">
                                    View Documentation
                                </button>
                            </div>
                        </div>

                        <div className="info-sidebar">
                            <div className="glass-card info-card">
                                <h3>📊 Statistics</h3>
                                <div className="stat-item">
                                    <span>Folders</span>
                                    <strong>{selectedProject.structure.length}</strong>
                                </div>
                                <div className="stat-item">
                                    <span>Total Items</span>
                                    <strong>
                                        {selectedProject.structure.reduce(
                                            (sum, item) => sum + item.items.length,
                                            0,
                                        )}
                                    </strong>
                                </div>
                            </div>

                            <div className="glass-card info-card">
                                <h3>🚀 Features</h3>
                                <ul className="features-list">
                                    <li>✓ Modular Architecture</li>
                                    <li>✓ Type-Safe Code</li>
                                    <li>✓ Testing Framework</li>
                                    <li>✓ Configuration Ready</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="empty-state">
                        <div className="glass-card">
                            <h2>🎯 Select a Language</h2>
                            <p>
                                Please select a programming language from the settings to view
                                project structures and frameworks.
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Main;
