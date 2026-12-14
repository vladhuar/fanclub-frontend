import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AboutPage } from './pages/AboutPage'
import { AdminPage } from './pages/AdminPage'
import { AlbumPage } from './pages/AlbumPage'
import { AudioPage } from './pages/AudioPage'
import { DiscographyPage } from './pages/DiscographyPage'
import { EditPostPage } from './pages/EditPostPage'
import { FeedPage } from './pages/FeedPage'
import { HomePage } from './pages/HomePage'
import { LivePage } from './pages/LivePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { PostDetailPage } from './pages/PostDetailPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { ProfilePage } from './pages/ProfilePage'
import { PublicProfilePage } from './pages/PublicProfilePage'
import { RegisterPage } from './pages/RegisterPage'
import { VerifyPage } from './pages/VerifyPage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="feed" element={<FeedPage />} />
        <Route path="discografia" element={<DiscographyPage />} />
        <Route path="discografia/:album" element={<AlbumPage />} />
        <Route path="audios" element={<AudioPage />} />
        <Route path="en-vivo" element={<LivePage />} />
        <Route path="sobre" element={<AboutPage />} />
        <Route path="publicaciones/:id" element={<PostDetailPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="privacidad" element={<PrivacyPage />} />
        <Route path="verificar/:token" element={<VerifyPage />} />
        <Route path="u/:username" element={<PublicProfilePage />} />
        {/* Publicar ya no es una página: el formulario vive en el feed. */}
        <Route path="crear" element={<Navigate to="/feed?compose=1" replace />} />
        <Route
          path="publicaciones/:id/editar"
          element={
            <ProtectedRoute>
              <EditPostPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="perfil"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin"
          element={
            <ProtectedRoute>
              <AdminPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="notificaciones"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
