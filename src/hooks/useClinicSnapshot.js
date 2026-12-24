import { useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { buildConsoleBrief } from '../utils/consoleBrief';

function listFrom(snap) {
  const v = snap.val();
  return v ? Object.entries(v).map(([id, item]) => ({ id, ...item })) : [];
}

export function useClinicSnapshot(pathname) {
  const { clinicPath, clinicId, clinicInfo, loadingClinic, userRole, userCategory, plan, hasCap, hasFeature } = useClinic();
  const [appointments, setAppointments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [schedules, setSchedules] = useState({});
  const [branches, setBranches] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [messages, setMessages] = useState([]);
  const [blog, setBlog] = useState([]);
  const [settings, setSettings] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [staff, setStaff] = useState([]);
  const [stories, setStories] = useState([]);
  const [offers, setOffers] = useState([]);
  const [groupOffers, setGroupOffers] = useState([]);
  const [whatsappOnboarding, setWhatsappOnboarding] = useState(null);

  useEffect(() => {
    if (loadingClinic || !clinicId || !clinicPath) return undefined;
    const fail = () => {};
    const unsubs = [
      onValue(ref(database, clinicPath('appointments')), (snap) => {
        let all = listFrom(snap);
        if (userRole === 'worker' && userCategory) {
          all = all.filter((apt) => apt.category === userCategory);
        }
        setAppointments(all);
      }, fail),
      onValue(ref(database, clinicPath('customers')), (s) => setCustomers(listFrom(s)), fail),
      onValue(ref(database, clinicPath('services')), (s) => setServices(listFrom(s)), fail),
      onValue(ref(database, clinicPath('scheduleSettings')), (s) => setSchedules(s.val() || {}), fail),
      onValue(ref(database, clinicPath('branches')), (s) => setBranches(listFrom(s)), fail),
      onValue(ref(database, clinicPath('waitlist')), (s) => setWaitlist(listFrom(s)), fail),
      onValue(ref(database, clinicPath('winbackMessages')), (s) => setMessages(listFrom(s)), fail),
      onValue(ref(database, clinicPath('blog')), (s) => setBlog(listFrom(s)), fail),
      onValue(ref(database, clinicPath('appointmentSettings')), (s) => setSettings(s.val()), fail),
      onValue(ref(database, clinicPath('orders')), (s) => setOrders(listFrom(s)), fail),
      onValue(ref(database, clinicPath('products')), (s) => setProducts(listFrom(s)), fail),
      onValue(ref(database, clinicPath('users')), (s) => setStaff(listFrom(s)), fail),
      onValue(ref(database, clinicPath('stories')), (s) => setStories(listFrom(s)), fail),
      onValue(ref(database, clinicPath('winbackOffers')), (s) => setOffers(listFrom(s)), fail),
      onValue(ref(database, clinicPath('groupOffers')), (s) => setGroupOffers(listFrom(s)), fail),
      onValue(ref(database, `clinics/${clinicId}/messaging/onboarding`), (s) => setWhatsappOnboarding(s.val()), fail),
    ];
    return () => unsubs.forEach((u) => u());
  }, [clinicPath, clinicId, loadingClinic, userRole, userCategory]);

  const brief = useMemo(
    () => buildConsoleBrief({
      pathname,
      clinicInfo,
      clinicId,
      plan,
      hasCap,
      hasFeature,
      appointments,
      customers,
      services,
      schedules,
      branches,
      waitlist,
      messages,
      blog,
      settings,
      orders,
      products,
      staff,
      stories,
      offers,
      groupOffers,
      whatsappOnboarding,
    }),
    [pathname, clinicInfo, clinicId, plan, hasCap, hasFeature, appointments, customers, services, schedules, branches, waitlist, messages, blog, settings, orders, products, staff, stories, offers, groupOffers, whatsappOnboarding],
  );

  return brief;
}
