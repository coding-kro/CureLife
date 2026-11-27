import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { serviceDashboardStyles } from '../assets/dummyStyles';

import {
  BadgeIndianRupee,
  Calculator,
  Calendar,
  CheckCircle,
  ClipboardList,
  Search,
  XCircle,
} from 'lucide-react';

// API configuration
const API_BASE = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const INITIAL_COUNT = 8;

// Normalize service data coming from the backend
function normalizeService(doc, index = 0) {
  if (!doc) return null;

  const id = doc._id || doc.id || `service-${index}`;

  const name = doc.name || doc.title || doc.serviceName || 'Untitled Service';

  const price =
    Number(doc.price ?? doc.fee ?? doc.fees ?? doc.cost ?? doc.amount ?? 0) ||
    0;

  const image =
    doc.imageUrl ||
    doc.image ||
    doc.avatar ||
    `https://i.pravatar.cc/150?u=${encodeURIComponent(id)}`;

  const totalAppointments =
    doc.totalAppointments ??
    doc.appointments?.total ??
    doc.count ??
    doc.stats?.total ??
    doc.bookings ??
    0;

  const completed =
    doc.completed ??
    doc.appointments?.completed ??
    doc.stats?.completed ??
    doc.completedAppointments ??
    0;

  const canceled =
    doc.canceled ??
    doc.appointments?.canceled ??
    doc.stats?.canceled ??
    doc.canceledAppointments ??
    0;

  return {
    id: String(id),
    name,
    price,
    image,
    totalAppointments: Number(totalAppointments) || 0,
    completed: Number(completed) || 0,
    canceled: Number(canceled) || 0,
    raw: doc,
  };
}

// Extract service arrays from different possible API response formats
function extractServices(body) {
  if (Array.isArray(body)) return body;

  if (!body || typeof body !== 'object') return [];

  if (Array.isArray(body.services)) return body.services;
  if (Array.isArray(body.data)) return body.data;
  if (Array.isArray(body.items)) return body.items;

  if (body.data && typeof body.data === 'object') {
    if (Array.isArray(body.data.services)) return body.data.services;
    if (Array.isArray(body.data.items)) return body.data.items;
  }

  return [];
}

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function StatCard({ icon, label, value }) {
  return (
    <div className={serviceDashboardStyles.statCard.container}>
      <div className={serviceDashboardStyles.statCard.iconContainer}>
        {icon}
      </div>

      <div>
        <div className={serviceDashboardStyles.statCard.label}>{label}</div>

        <div className={serviceDashboardStyles.statCard.value}>{value}</div>
      </div>
    </div>
  );
}

function ServiceDashboard({ services: servicesProp = null }) {
  const hasParentServices = Array.isArray(servicesProp);

  const [services, setServices] = useState(() =>
    hasParentServices ? servicesProp.map(normalizeService).filter(Boolean) : [],
  );

  const [loading, setLoading] = useState(!hasParentServices);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const mountedRef = useRef(false);
  const fetchingRef = useRef(false);
  const pollHandleRef = useRef(null);

  // Build API request options
  const buildFetchOptions = useCallback(() => {
    const headers = {
      'Content-Type': 'application/json',
    };

    // Include a Bearer token if your admin authentication uses one.
    const token = localStorage.getItem('authToken');

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    return {
      method: 'GET',
      credentials: 'include',
      headers,
    };
  }, []);

  // Fetch services and their appointment statistics
  const fetchServices = useCallback(
    async ({ showLoading = true } = {}) => {
      if (fetchingRef.current || !mountedRef.current) return;

      fetchingRef.current = true;

      if (showLoading) {
        setLoading(true);
        setError(null);
      }

      try {
        const url = `${API_BASE}/api/service-appointments/stats/summary`;

        const response = await fetch(url, buildFetchOptions());

        const body = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            body?.message || `Failed to fetch services (${response.status})`,
          );
        }

        if (body?.success === false) {
          throw new Error(body.message || 'Failed to load services');
        }

        const list = extractServices(body);

        const normalized = list
          .map((doc, index) => normalizeService(doc, index))
          .filter(Boolean);

        if (mountedRef.current) {
          setServices(normalized);
          setError(null);
        }
      } catch (err) {
        console.error('Service fetch error:', err);

        if (mountedRef.current) {
          setError(err.message || 'Failed to load services');
        }
      } finally {
        fetchingRef.current = false;

        if (mountedRef.current && showLoading) {
          setLoading(false);
        }
      }
    },
    [buildFetchOptions],
  );

  // Keep services synchronized when provided by the parent
  useEffect(() => {
    if (!hasParentServices) return;

    setServices(servicesProp.map(normalizeService).filter(Boolean));

    setLoading(false);
    setError(null);
  }, [hasParentServices, servicesProp]);

  // Main fetching, polling and event listeners
  useEffect(() => {
    mountedRef.current = true;

    if (hasParentServices) {
      return () => {
        mountedRef.current = false;
      };
    }

    fetchServices({ showLoading: true });

    function startPolling() {
      if (pollHandleRef.current) return;

      pollHandleRef.current = setInterval(() => {
        if (document.visibilityState === 'visible') {
          fetchServices({ showLoading: false });
        }
      }, 10000);
    }

    function stopPolling() {
      if (pollHandleRef.current) {
        clearInterval(pollHandleRef.current);
        pollHandleRef.current = null;
      }
    }

    function handleFocus() {
      fetchServices({ showLoading: false });
    }

    function handleServicesUpdated() {
      fetchServices({ showLoading: false });
    }

    function handleStorage(event) {
      if (event.key === 'service_bookings_updated') {
        fetchServices({ showLoading: false });
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        fetchServices({ showLoading: false });
      }
    }

    window.addEventListener('focus', handleFocus);
    window.addEventListener('services:updated', handleServicesUpdated);
    window.addEventListener('storage', handleStorage);

    document.addEventListener('visibilitychange', handleVisibilityChange);

    startPolling();

    return () => {
      mountedRef.current = false;

      stopPolling();

      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('services:updated', handleServicesUpdated);
      window.removeEventListener('storage', handleStorage);

      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchServices, hasParentServices]);

  // Global refresh helper
  useEffect(() => {
    window.refreshServices = () => {
      if (!hasParentServices) {
        fetchServices({ showLoading: true });
      }
    };

    return () => {
      delete window.refreshServices;
    };
  }, [fetchServices, hasParentServices]);

  // Search and filtering
  const filteredServices = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    if (!query) return services;

    const queryNumber = Number(query);

    return services.filter((service) => {
      if (service.name.toLowerCase().includes(query)) {
        return true;
      }

      if (
        query !== '' &&
        !Number.isNaN(queryNumber) &&
        service.price <= queryNumber
      ) {
        return true;
      }

      return service.price.toString().includes(query);
    });
  }, [services, searchQuery]);

  // Reset pagination when search changes
  useEffect(() => {
    setShowAll(false);
  }, [searchQuery]);

  const visibleServices = showAll
    ? filteredServices
    : filteredServices.slice(0, INITIAL_COUNT);

  // Dashboard statistics
  const totals = useMemo(() => {
    return filteredServices.reduce(
      (acc, service) => {
        acc.totalServices += 1;
        acc.totalAppointments += service.totalAppointments;
        acc.totalCompleted += service.completed;
        acc.totalCanceled += service.canceled;
        acc.totalEarning += service.completed * service.price;

        return acc;
      },
      {
        totalServices: 0,
        totalAppointments: 0,
        totalCompleted: 0,
        totalCanceled: 0,
        totalEarning: 0,
      },
    );
  }, [filteredServices]);

  return (
    <div className={serviceDashboardStyles.container}>
      <div className={serviceDashboardStyles.innerContainer}>
        {/* Header */}
        <div className={serviceDashboardStyles.header.container}>
          <div>
            <h1 className={serviceDashboardStyles.header.title}>
              Service Dashboard
            </h1>

            <p className={serviceDashboardStyles.header.subtitle}>
              Overview of services, appointments and earnings
            </p>
          </div>

          {/* Refresh */}
          <div className={serviceDashboardStyles.refresh.container}>
            <div className={serviceDashboardStyles.refresh.countText}>
              {loading ? 'Loading...' : `${filteredServices.length} services`}
            </div>

            <button
              onClick={() => {
                if (!hasParentServices) {
                  fetchServices({ showLoading: true });
                }
              }}
              disabled={loading || hasParentServices}
              className={serviceDashboardStyles.refresh.button(
                hasParentServices,
              )}
              title={
                hasParentServices
                  ? 'Services provided by parent component'
                  : 'Refresh services'
              }
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Statistics */}
        <div className={serviceDashboardStyles.statGrid}>
          <StatCard
            icon={<ClipboardList size={18} />}
            label="Total Services"
            value={totals.totalServices}
          />

          <StatCard
            icon={<Calculator size={18} />}
            label="Total Appointments"
            value={totals.totalAppointments}
          />

          <StatCard
            icon={<BadgeIndianRupee size={18} />}
            label="Total Earnings"
            value={formatCurrency(totals.totalEarning)}
          />

          <StatCard
            icon={<CheckCircle size={18} />}
            label="Completed"
            value={totals.totalCompleted}
          />

          <StatCard
            icon={<XCircle size={18} />}
            label="Canceled"
            value={totals.totalCanceled}
          />
        </div>

        {/* Search */}
        <div className={serviceDashboardStyles.search.container}>
          <div className={serviceDashboardStyles.search.inputContainer}>
            <Search size={16} className="text-emerald-700" />

            <input
              type="text"
              placeholder="Search services..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={serviceDashboardStyles.search.input}
            />

            {searchQuery.length > 0 && (
              <XCircle
                size={16}
                className="text-red-500 cursor-pointer"
                onClick={() => setSearchQuery('')}
              />
            )}
          </div>
        </div>

        {/* Service Table */}
        <div className={serviceDashboardStyles.table.container}>
          {/* Tablet Header */}
          <div className={serviceDashboardStyles.table.headerMd}>
            <div className={serviceDashboardStyles.table.headerText}>
              Service
            </div>

            <div className={serviceDashboardStyles.table.headerText}>
              Appointments
            </div>

            <div className={serviceDashboardStyles.table.headerText}>
              Completed
            </div>

            <div className={serviceDashboardStyles.table.headerText}>
              Canceled
            </div>

            <div className={serviceDashboardStyles.table.headerText}>
              Earning
            </div>
          </div>

          {/* Desktop Header */}
          <div className={serviceDashboardStyles.table.headerLg}>
            <div className="col-span-5">Service</div>
            <div className="col-span-2">Price</div>

            <div className={serviceDashboardStyles.table.headerTextLg(1)}>
              Appointments
            </div>

            <div className={serviceDashboardStyles.table.headerTextLg(1)}>
              Completed
            </div>

            <div className={serviceDashboardStyles.table.headerTextLg(1)}>
              Canceled
            </div>

            <div className="col-span-2 text-right">Earning</div>
          </div>

          {/* Table Body */}
          <div className={serviceDashboardStyles.table.body}>
            {loading ? (
              <div className={serviceDashboardStyles.states.loading}>
                Loading services...
              </div>
            ) : error ? (
              <div className={serviceDashboardStyles.states.error}>
                Error: {error}
                <button
                  onClick={() => fetchServices({ showLoading: true })}
                  className="ml-2 underline"
                >
                  Try again
                </button>
              </div>
            ) : visibleServices.length === 0 ? (
              <div className={serviceDashboardStyles.states.empty}>
                No services found.
              </div>
            ) : (
              visibleServices.map((service) => {
                const earning = service.completed * service.price;

                return (
                  <div
                    key={service.id}
                    className={serviceDashboardStyles.table.row}
                  >
                    {/* Tablet View */}
                    <div className={serviceDashboardStyles.table.tabletView}>
                      <div className="flex items-center gap-3">
                        <div
                          className={serviceDashboardStyles.table.tabletImage}
                        >
                          <img
                            src={service.image}
                            alt={service.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div
                          className={
                            serviceDashboardStyles.table.tabletTextContainer
                          }
                        >
                          <div
                            className={
                              serviceDashboardStyles.table.tabletServiceName
                            }
                          >
                            {service.name}
                          </div>

                          <div
                            className={serviceDashboardStyles.table.tabletPrice}
                          >
                            {formatCurrency(service.price)}
                          </div>
                        </div>
                      </div>

                      <div className={serviceDashboardStyles.table.tabletCell}>
                        {service.totalAppointments}
                      </div>

                      <div
                        className={`${serviceDashboardStyles.table.tabletCell} text-emerald-700`}
                      >
                        {service.completed}
                      </div>

                      <div
                        className={`${serviceDashboardStyles.table.tabletCell} text-red-500`}
                      >
                        {service.canceled}
                      </div>

                      <div
                        className={`${serviceDashboardStyles.table.tabletCell} text-right`}
                      >
                        {formatCurrency(earning)}
                      </div>
                    </div>

                    {/* Desktop View */}
                    <div className={serviceDashboardStyles.table.desktopView}>
                      <div className="col-span-5 flex items-center gap-4">
                        <div
                          className={serviceDashboardStyles.table.desktopImage}
                        >
                          <img
                            src={service.image}
                            alt={service.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <h3
                          className={
                            serviceDashboardStyles.table.desktopServiceName
                          }
                        >
                          {service.name}
                        </h3>
                      </div>

                      <div
                        className={serviceDashboardStyles.table.desktopCell(2)}
                      >
                        {formatCurrency(service.price)}
                      </div>

                      <div
                        className={serviceDashboardStyles.table.desktopCenterCell(
                          1,
                        )}
                      >
                        {service.totalAppointments}
                      </div>

                      <div
                        className={serviceDashboardStyles.table.desktopCenterCell(
                          1,
                        )}
                      >
                        {service.completed}
                      </div>

                      <div
                        className={serviceDashboardStyles.table.desktopCenterCell(
                          1,
                        )}
                      >
                        {service.canceled}
                      </div>

                      <div
                        className={`${serviceDashboardStyles.table.desktopCell(2)} text-right`}
                      >
                        {formatCurrency(earning)}
                      </div>
                    </div>

                    {/* Mobile View */}
                    <div className={serviceDashboardStyles.table.mobileView}>
                      <div className="flex items-start gap-3">
                        <div
                          className={serviceDashboardStyles.table.mobileImage}
                        >
                          <img
                            src={service.image}
                            alt={service.name}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div
                            className={
                              serviceDashboardStyles.table.mobileServiceHeader
                            }
                          >
                            <h3
                              className={
                                serviceDashboardStyles.table.mobileServiceName
                              }
                            >
                              {service.name}
                            </h3>

                            <div className="text-sm font-medium">
                              {formatCurrency(service.price)}
                            </div>
                          </div>

                          <div
                            className={
                              serviceDashboardStyles.table.mobileStatsContainer
                            }
                          >
                            <div
                              className={serviceDashboardStyles.table.mobileStatItem(
                                'emerald',
                              )}
                            >
                              <Calendar size={14} />

                              <span className="leading-none">
                                {service.totalAppointments} Appointments
                              </span>
                            </div>

                            <div
                              className={serviceDashboardStyles.table.mobileStatItem(
                                'emerald',
                              )}
                            >
                              <CheckCircle size={14} />

                              <span className="leading-none text-emerald-700">
                                {service.completed} Completed
                              </span>
                            </div>

                            <div
                              className={serviceDashboardStyles.table.mobileStatItem(
                                'red',
                              )}
                            >
                              <XCircle size={14} />

                              <span className="leading-none text-red-500">
                                {service.canceled} Canceled
                              </span>
                            </div>

                            <div
                              className={serviceDashboardStyles.table.mobileStatItem(
                                'emerald',
                              )}
                            >
                              <BadgeIndianRupee size={14} />

                              <span className="leading-none">
                                Total Earning: {formatCurrency(earning)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Show More / Show Less */}
        {filteredServices.length > INITIAL_COUNT && !loading && (
          <div className={serviceDashboardStyles.showMore.container}>
            <button
              onClick={() => setShowAll((previous) => !previous)}
              className={serviceDashboardStyles.showMore.button}
            >
              {showAll
                ? 'Show less'
                : `Show more (${filteredServices.length - INITIAL_COUNT})`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default ServiceDashboard;
