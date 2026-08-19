import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { App } from './App'
import { Sandbox } from './pages/Sandbox'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Report definitions change only when this UI changes them, and every
      // mutation invalidates the list explicitly. Refetching on tab focus would
      // be pure noise against a local backend.
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <Sandbox /> },
      // A saved report is a URL, so a colleague can be sent straight to it.
      { path: 'r/:name', element: <Sandbox /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
