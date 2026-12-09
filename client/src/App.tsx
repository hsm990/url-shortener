import { lazy, Suspense } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import './App.css'
import Home from './pages/Home'
import NotFound from './pages/NotFound'

const Stats = lazy(() => import('./pages/Stats'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
})

function RouteFallback() {
  return (
    <div className="boot-loader" role="status">
      <span className="spinner" aria-hidden="true" />
      Loading…
    </div>
  )
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/stats"
            element={
              <Suspense fallback={<RouteFallback />}>
                <Stats />
              </Suspense>
            }
          />
          <Route
            path="/stats/:code"
            element={
              <Suspense fallback={<RouteFallback />}>
                <Stats />
              </Suspense>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App

