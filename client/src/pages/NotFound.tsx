import { Link } from 'react-router-dom'
import { Footer, Topbar } from '../components/layout'

function NotFound() {
  return (
    <div className="page">
      <Topbar />

      <main className="gate-main">
        <section className="gate-card">
          <span className="gate-eyebrow">404</span>
          <h1>This page does not exist</h1>
          <p>
            The link you followed may be broken, or the page may have moved.
            Create a fresh short link instead.
          </p>
          <div className="error-actions">
            <Link className="button button--primary" to="/">
              Shorten a link
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default NotFound
