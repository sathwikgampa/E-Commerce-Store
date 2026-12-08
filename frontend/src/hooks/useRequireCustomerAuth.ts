import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { isCustomerAuthenticated } from '../config/userAuth';

export const useRequireCustomerAuth = () => {
  const navigate = useNavigate();
  const location = useLocation();

  return useCallback(
    (actionReason = 'add items to your cart'): boolean => {
      if (isCustomerAuthenticated()) return true;

      toast.info(`Please sign in to ${actionReason}`);
      navigate('/login', {
        state: {
          from: `${location.pathname}${location.search}`,
          reason: actionReason,
        },
      });
      return false;
    },
    [navigate, location.pathname, location.search]
  );
};
