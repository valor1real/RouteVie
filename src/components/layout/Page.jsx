import "./Page.css";

function Page({ title, description, children }) {
  return (
    <div className="page">
      {/* PAGE HEADER */}
      <header className="page__header">
        <h1 className="page__title">{title}</h1>

        {description && <p className="page__description">{description}</p>}
      </header>

      {/* PAGE CONTENT */}
      <section className="page__content">{children}</section>
    </div>
  );
}

export default Page;
