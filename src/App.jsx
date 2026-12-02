import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider, useStore } from './lib/store.jsx';
import Layout from './components/Layout.jsx';
import Find from './pages/public/Find.jsx';
import ShelterDetail from './pages/public/ShelterDetail.jsx';
import EventDetail, { Registered } from './pages/public/EventDetail.jsx';
import Saved from './pages/public/Saved.jsx';
import SignIn from './pages/SignIn.jsx';
import Help from './pages/Help.jsx';
import VolunteerHome from './pages/volunteer/VolunteerHome.jsx';
import ShiftDetail from './pages/volunteer/ShiftDetail.jsx';
import MyShift from './pages/volunteer/MyShift.jsx';
import CheckinList, { CheckinEvent } from './pages/volunteer/Checkin.jsx';
import Overview from './pages/manager/Overview.jsx';
import ManageShelters from './pages/manager/ManageShelters.jsx';
import EditShelter from './pages/manager/EditShelter.jsx';
import Activities from './pages/manager/Activities.jsx';
import CreateActivity from './pages/manager/CreateActivity.jsx';
import ActivityDetail from './pages/manager/ActivityDetail.jsx';
import ManageShifts, { EditShift } from './pages/manager/ManageShifts.jsx';

function Require({ role, children }) {
  const { user } = useStore();
  const loc = useLocation();
  if (!user || user.role !== role) {
    const reason = role === 'manager' ? 'Sign in as an approved manager to use the provider workspace.' : 'Sign in as a volunteer to find shifts and check people in.';
    return <Navigate to={`/signin?next=${encodeURIComponent(loc.pathname)}&reason=${encodeURIComponent(reason)}`} replace />;
  }
  return children;
}

export default function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Find mode="shelter" />} />
            <Route path="/events" element={<Find mode="events" />} />
            <Route path="/shelter/:id" element={<ShelterDetail />} />
            <Route path="/event/:id" element={<EventDetail />} />
            <Route path="/event/:id/registered/:regId" element={<Registered />} />
            <Route path="/saved" element={<Saved />} />
            <Route path="/signin" element={<SignIn />} />
            <Route path="/help" element={<Help />} />
            <Route path="/volunteer" element={<Require role="volunteer"><VolunteerHome /></Require>} />
            <Route path="/volunteer/shift/:id" element={<Require role="volunteer"><ShiftDetail /></Require>} />
            <Route path="/volunteer/my/:id" element={<Require role="volunteer"><MyShift /></Require>} />
            <Route path="/volunteer/checkin" element={<Require role="volunteer"><CheckinList /></Require>} />
            <Route path="/volunteer/checkin/:occId" element={<Require role="volunteer"><CheckinEvent /></Require>} />
            <Route path="/manage" element={<Require role="manager"><Overview /></Require>} />
            <Route path="/manage/shelters" element={<Require role="manager"><ManageShelters /></Require>} />
            <Route path="/manage/shelter/new" element={<Require role="manager"><EditShelter /></Require>} />
            <Route path="/manage/shelter/:id" element={<Require role="manager"><EditShelter /></Require>} />
            <Route path="/manage/activities" element={<Require role="manager"><Activities /></Require>} />
            <Route path="/manage/activities/new" element={<Require role="manager"><CreateActivity /></Require>} />
            <Route path="/manage/activity/:id" element={<Require role="manager"><ActivityDetail /></Require>} />
            <Route path="/manage/shifts" element={<Require role="manager"><ManageShifts /></Require>} />
            <Route path="/manage/shift/new" element={<Require role="manager"><EditShift /></Require>} />
            <Route path="/manage/shift/:id" element={<Require role="manager"><EditShift /></Require>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </HashRouter>
    </StoreProvider>
  );
}
