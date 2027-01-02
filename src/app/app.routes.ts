import { Routes } from '@angular/router';
import { authGuard, guestGuard, loginRequiredGuard, permissionGuard } from '@core/auth/auth.guards';
import { ShellComponent } from '@core/layout/shell.component';
import { ADMIN_PERMISSIONS } from '@core/navigation/admin-tools';
import { offlineLaunchGuard } from '@core/pwa/offline-launch';
import { connectionGuard } from '@core/server/connection.service';
import { startGuard } from '@core/start/app-start';
import { latestVersionGuard } from '@core/version/latest-version.guard';

/** Each feature is lazy-loaded. The whole site needs a session except login, validate and descargar (accounts are created privately). */
export const routes: Routes = [
  // Development only, without a session: the pack break, again and again, to tune it. ngDevMode is false in a
  // production build, so the build drops the page altogether
  ...(typeof ngDevMode !== 'undefined' && ngDevMode
    ? [
        {
          path: 'dev/pack-break',
          title: 'Prueba · ERAS',
          loadComponent: () => import('@features/editions/pack-break-preview.page').then((m) => m.PackBreakPreviewPage),
        },
      ]
    : []),
  {
    path: '',
    component: ShellComponent,
    // The installed app: the start screen first; then a screen that needs the server offers to connect (routeNeedsServer)
    canActivateChild: [startGuard, loginRequiredGuard, connectionGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      {
        path: 'home',
        title: 'ERAS',
        // Started without the connection (the installed app): "Jugar", where Modo solo sin conexión is
        canActivate: [offlineLaunchGuard],
        loadComponent: () => import('@features/home/home.page').then((m) => m.HomePage),
      },
      {
        path: 'play',
        title: 'Jugar · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/home/play.page').then((m) => m.PlayPage),
      },
      {
        path: 'missions',
        title: 'Misiones · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/home/missions.page').then((m) => m.MissionsPage),
      },
      {
        path: 'library',
        title: 'Cartas · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/home/library.page').then((m) => m.LibraryPage),
      },
      {
        path: 'social',
        title: 'Social · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/home/social.page').then((m) => m.SocialPage),
      },
      {
        path: 'cards',
        title: 'Cartas · ERAS',
        loadComponent: () => import('@features/cards/cards.page').then((m) => m.CardsPage),
      },
      {
        path: 'cards/editions',
        title: 'Ediciones · ERAS',
        loadComponent: () => import('@features/cards/editions/card-editions.page').then((m) => m.CardEditionsPage),
      },
      // The player's collection: the editions with how many of their cards they own, and one edition's cards in grey
      // when missing
      {
        path: 'cards/collection',
        title: 'Colección · ERAS',
        canMatch: [authGuard],
        data: { collection: true },
        loadComponent: () => import('@features/cards/editions/card-editions.page').then((m) => m.CardEditionsPage),
      },
      {
        path: 'cards/collection/:editionId',
        title: 'Colección · ERAS',
        canMatch: [authGuard],
        data: { collection: true },
        loadComponent: () => import('@features/cards/editions/card-editions.page').then((m) => m.CardEditionsPage),
      },
      {
        path: 'cards/editions/:editionId',
        title: 'Ediciones · ERAS',
        loadComponent: () => import('@features/cards/editions/card-editions.page').then((m) => m.CardEditionsPage),
      },
      {
        path: 'editions',
        title: 'Tienda · ERAS',
        loadComponent: () => import('@features/editions/editions.page').then((m) => m.EditionsPage),
      },
      {
        path: 'editions/:editionId',
        title: 'Tienda · ERAS',
        loadComponent: () => import('@features/editions/edition-shop.page').then((m) => m.EditionShopPage),
      },
      {
        path: 'booster-result',
        title: 'Apertura · ERAS',
        loadComponent: () => import('@features/editions/booster-result.page').then((m) => m.BoosterResultPage),
      },
      {
        path: 'login',
        canMatch: [guestGuard],
        title: 'Iniciar sesión · ERAS',
        loadComponent: () => import('@features/auth/login.page').then((m) => m.LoginPage),
      },
      {
        // Same path as the Vue app: it is the link the verification e-mail points to
        path: 'validate',
        title: 'Validar cuenta · ERAS',
        loadComponent: () => import('@features/auth/validate.page').then((m) => m.ValidatePage),
      },
      {
        // Public, and shown without waiting for the server (SERVERLESS_PAGES)
        path: 'descargar',
        title: 'Descargar · ERAS',
        loadComponent: () => import('@features/home/download/download.page').then((m) => m.DownloadPage),
      },
      {
        path: 'profile',
        title: 'Mi perfil · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/profile/profile.page').then((m) => m.ProfilePage),
      },
      {
        path: 'profile/history',
        title: 'Historial · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/profile/match-history.page').then((m) => m.MatchHistoryPage),
      },
      {
        path: 'profile/history/rival-deck',
        title: 'Mazo del rival · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/profile/rival-deck.page').then((m) => m.RivalDeckPage),
      },
      {
        path: 'public-decks',
        title: 'Mazos públicos · ERAS',
        loadComponent: () => import('@features/decks/public-decks.page').then((m) => m.PublicDecksPage),
      },
      {
        path: 'my-decks',
        title: 'Mazos · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/decks/my-decks.page').then((m) => m.MyDecksPage),
      },
      {
        path: 'deck/:id',
        title: 'Mazo · ERAS',
        loadComponent: () => import('@features/decks/deck-view.page').then((m) => m.DeckViewPage),
      },
      {
        path: 'deck-builder',
        title: 'Constructor de mazos · ERAS',
        canDeactivate: [(page: { confirmLeave?: () => Promise<boolean> }) => page.confirmLeave?.() ?? true],
        loadComponent: () => import('@features/decks/deck-builder/deck-builder.page').then((m) => m.DeckBuilderPage),
      },
      {
        path: 'admin',
        title: 'Administración · ERAS',
        canMatch: [permissionGuard(...ADMIN_PERMISSIONS)],
        loadComponent: () => import('@features/admin/admin.page').then((m) => m.AdminPage),
      },
      {
        // Same paths as the Vue app
        path: 'users-manager',
        title: 'Usuarios · ERAS',
        canMatch: [permissionGuard('manage_users')],
        loadComponent: () => import('@features/admin/users.page').then((m) => m.UsersPage),
      },
      {
        path: 'activity-log',
        title: 'Registro de actividad · ERAS',
        canMatch: [permissionGuard('manage_users')],
        loadComponent: () => import('@features/admin/activity-log.page').then((m) => m.ActivityLogPage),
      },
      {
        path: 'roles',
        title: 'Roles · ERAS',
        canMatch: [permissionGuard('manage_roles')],
        loadComponent: () => import('@features/admin/roles.page').then((m) => m.RolesPage),
      },
      {
        path: 'permissions',
        title: 'Permisos · ERAS',
        canMatch: [permissionGuard('manage_permissions', 'read_permissions')],
        loadComponent: () => import('@features/admin/permissions.page').then((m) => m.PermissionsPage),
      },
      {
        path: 'card-ref',
        title: 'Datos de referencia · ERAS',
        canMatch: [permissionGuard('manage_cards')],
        loadComponent: () => import('@features/admin/card-ref/card-ref.page').then((m) => m.CardRefPage),
      },
      {
        path: 'games-manager',
        title: 'Registro de partidas · ERAS',
        canMatch: [permissionGuard('manage_decks')],
        loadComponent: () => import('@features/admin/games/games.page').then((m) => m.GamesPage),
      },
      {
        path: 'tierlist',
        title: 'Tierlist · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/tierlist/tierlist.page').then((m) => m.TierlistPage),
      },
      {
        path: 'ruling',
        title: 'Cómo jugar · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/ruling/ruling.page').then((m) => m.RulingPage),
      },
      {
        path: 'card-editor',
        title: 'Editor de cartas · ERAS',
        canMatch: [permissionGuard('manage_cards')],
        canDeactivate: [(page: { confirmLeave?: () => Promise<boolean> }) => page.confirmLeave?.() ?? true],
        loadComponent: () => import('@features/admin/card-editor/card-editor.page').then((m) => m.CardEditorPage),
      },
      {
        path: 'card-meta',
        title: 'Metadatos de cartas · ERAS',
        canMatch: [permissionGuard('manage_cards')],
        loadComponent: () => import('@features/admin/card-meta.page').then((m) => m.CardMetaPage),
      },
      {
        path: 'ranking',
        title: 'Clasificación · ERAS',
        canMatch: [authGuard],
        loadComponent: () => import('@features/simulator/ranking.page').then((m) => m.RankingPage),
      },
      {
        path: 'simulator',
        title: 'Simulador · ERAS',
        canMatch: [authGuard],
        canActivate: [latestVersionGuard],
        loadComponent: () => import('@features/simulator/lobby.page').then((m) => m.LobbyPage),
      },
      {
        path: 'simulator/:roomId',
        title: 'Simulador · ERAS',
        canMatch: [authGuard],
        canActivate: [latestVersionGuard],
        loadComponent: () => import('@features/simulator/lobby.page').then((m) => m.LobbyPage),
      },
      {
        path: 'simulator/:roomId/board',
        title: 'Partida · ERAS',
        canMatch: [authGuard],
        canDeactivate: [(page: { confirmLeave?: () => Promise<boolean> }) => page.confirmLeave?.() ?? true],
        loadComponent: () => import('@features/simulator/board/board.page').then((m) => m.BoardPage),
      },
      // Old capitalized links shared from the Vue app
      { path: 'DeckBuilder', redirectTo: 'deck-builder' },
      { path: 'Home', redirectTo: 'home' },
      { path: 'Login', redirectTo: 'login' },
      { path: 'Validate', redirectTo: 'validate' },
      { path: 'Editions', redirectTo: 'editions' },
      { path: 'Cards', redirectTo: 'cards' },
      {
        path: '**',
        title: 'No encontrada · ERAS',
        loadComponent: () => import('@features/not-found/not-found.page').then((m) => m.NotFoundPage),
      },
    ],
  },
];
